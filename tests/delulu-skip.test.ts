import test from 'node:test';
import assert from 'node:assert/strict';
import {
    buildDeluluSkipUrl,
    buildSkipCacheKey,
    computeOutroTarget,
    evaluateNextEpisodeDecision,
    fetchDeluluSkip,
    parseDeluluSkipResponse,
    resolveActiveSkipPill,
    type SegmentType,
    type DeluluSkipResponse,
    type SkipSegment,
} from '../src/utils/delulu-skip.ts';

function seg(
    type: SegmentType,
    label: string,
    start: number,
    end: number
): SkipSegment {
    return {
        type,
        label,
        start,
        end,
    };
}

function tvData(segments?: SkipSegment[]): DeluluSkipResponse {
    return {
        found: true,
        tmdb_id: 1396,
        media_type: 'tv',
        season: 1,
        episode: 1,
        segments: segments ?? [
            seg('intro', 'Skip Intro', 60, 120),
            seg('outro', 'Next Episode', 1200, 1260),
        ],
    };
}

test('buildSkipCacheKey and buildDeluluSkipUrl validate params and strip slashes without fallback', () => {
    assert.equal(buildSkipCacheKey({ mediaType: 'tv', tmdbId: '1396', season: 1, episode: 2 }), 'tv:1396:s1e2');
    assert.equal(buildSkipCacheKey({ mediaType: 'movie', tmdbId: 550 }), 'movie:550');
    assert.equal(buildSkipCacheKey({ mediaType: 'tv', tmdbId: 0, season: 1, episode: 1 }), null);

    // Empty baseUrl override -> null
    assert.equal(buildDeluluSkipUrl({ mediaType: 'tv', tmdbId: 1396, season: 1, episode: 1 }, ''), null);
    assert.equal(
        buildDeluluSkipUrl({ mediaType: 'tv', tmdbId: 1396, season: 1, episode: 1 }),
        'https://delulu-skip.delulu-skip.workers.dev/skip/tv/1396/1/1'
    );
    assert.equal(
        buildDeluluSkipUrl(
            { mediaType: 'movie', tmdbId: 550 },
            'https://delulu-skip.delulu-skip.workers.dev/'
        ),
        'https://delulu-skip.delulu-skip.workers.dev/skip/movie/550'
    );
});

test('parseDeluluSkipResponse rejects malformed payloads and sanitizes invalid segments', () => {
    assert.equal(parseDeluluSkipResponse(null), null);
    assert.equal(parseDeluluSkipResponse({ found: 'yes', tmdb_id: 10, media_type: 'movie' }), null);

    const parsed = parseDeluluSkipResponse({
        found: true,
        tmdb_id: 1396,
        media_type: 'tv',
        season: 1,
        episode: 1,
        segments: [
            { type: 'intro', label: 'Skip Intro', start: 10, end: 5 }, // invalid end <= start
            { type: 'intro', label: 'Skip Intro', start: 311.33, end: 327.43 },
            { type: 'recap', label: 'Skip Recap', start: 0, end: 42.4 },
        ],
    });
    assert.ok(parsed);
    assert.equal(parsed.found, true);
    assert.equal(parsed.segments.length, 2);
    assert.equal(parsed.segments[0].type, 'recap');
    assert.equal(parsed.segments[1].type, 'intro');
    assert.equal(parsed.segments[1].start, 311.33);

    const notFound = parseDeluluSkipResponse({
        found: false,
        tmdb_id: 1396,
        media_type: 'tv',
        season: 1,
        episode: 99,
        segments: [],
    });
    assert.ok(notFound);
    assert.equal(notFound.found, false);
    assert.deepEqual(notFound.segments, []);
});

test('resolveActiveSkipPill respects priority and post-credits seek clamping', () => {
    const data = tvData([
        seg('recap', 'Skip Recap', 0, 75),
        seg('intro', 'Skip Intro', 60, 120),
        seg('outro', 'Next Episode', 1100, 1180),
        seg('post_credits', 'Post-Credits', 1190, 1240),
    ]);

    // Recap takes priority over overlapping Intro at t=65
    const at65 = resolveActiveSkipPill(data, 65, 1260);
    assert.equal(at65?.type, 'recap');
    assert.equal(at65?.seekTargetSec, 75);

    // At outro when post-credits exists -> target clamps to post_credits.start
    const at1120 = resolveActiveSkipPill(data, 1120, 1260, { suppressOutroForNextEpisode: true });
    assert.equal(at1120?.type, 'outro');
    assert.equal(at1120?.skipsToPostCredits, true);
    assert.equal(at1120?.seekTargetSec, 1190);

    // Post-credits itself is never emitted as a skippable pill
    assert.equal(resolveActiveSkipPill(data, 1200, 1260), null);
});

test('evaluateNextEpisodeDecision marks early <90% outro watched and handles post-credits & preferences', () => {
    // Outro at 80% (1000s / 1250s): must show card and markCurrentWatched: true
    const earlyOutro = tvData([seg('outro', 'Next Episode', 1000, 1250)]);
    const dEarly = evaluateNextEpisodeDecision({
        mediaType: 'tv',
        isTrailer: false,
        hasNextAiredEpisode: true,
        currentTimeSec: 1005,
        durationSec: 1250,
        isEnded: false,
        skipData: earlyOutro,
        autoplayNextEpisode: true,
        nextEpisodeToast: true,
    });
    assert.equal(dEarly.visible, true);
    assert.equal(dEarly.autoPlay, true);
    assert.equal(dEarly.shouldMarkCurrentWatched, true);
    assert.equal(dEarly.triggerReason, 'outro');

    // Autoplay OFF + Toast ON -> visible without countdown
    const dManualToast = evaluateNextEpisodeDecision({
        mediaType: 'tv',
        isTrailer: false,
        hasNextAiredEpisode: true,
        currentTimeSec: 1005,
        durationSec: 1250,
        isEnded: false,
        skipData: earlyOutro,
        autoplayNextEpisode: false,
        nextEpisodeToast: true,
    });
    assert.equal(dManualToast.visible, true);
    assert.equal(dManualToast.autoPlay, false);
    assert.equal(dManualToast.shouldMarkCurrentWatched, true);

    // Post-credits after outro -> do NOT pop up Next Episode card during outro or post-credits
    const withPostCredits = tvData([
        seg('outro', 'Next Episode', 1100, 1180),
        seg('post_credits', 'Post-Credits', 1185, 1240),
    ]);
    assert.equal(
        evaluateNextEpisodeDecision({
            mediaType: 'tv',
            isTrailer: false,
            hasNextAiredEpisode: true,
            currentTimeSec: 1120,
            durationSec: 1260,
            isEnded: false,
            skipData: withPostCredits,
            autoplayNextEpisode: true,
            nextEpisodeToast: true,
        }).visible,
        false
    );
    assert.equal(
        evaluateNextEpisodeDecision({
            mediaType: 'tv',
            isTrailer: false,
            hasNextAiredEpisode: true,
            currentTimeSec: 1242,
            durationSec: 1260,
            isEnded: false,
            skipData: withPostCredits,
            autoplayNextEpisode: true,
            nextEpisodeToast: true,
        }).triggerReason,
        'post_credits_end'
    );

    // No outro fallback -> triggers in last 35s or >= 96%, without autoPlay countdown
    const dNoOutro = evaluateNextEpisodeDecision({
        mediaType: 'tv',
        isTrailer: false,
        hasNextAiredEpisode: true,
        currentTimeSec: 2370,
        durationSec: 2400,
        isEnded: false,
        skipData: null,
        autoplayNextEpisode: true,
        nextEpisodeToast: true,
    });
    assert.equal(dNoOutro.visible, true);
    assert.equal(dNoOutro.autoPlay, false);
    assert.equal(dNoOutro.triggerReason, 'fallback_threshold');
    assert.equal(dNoOutro.shouldMarkCurrentWatched, true);

    // Last / unaired episode or Movie -> never shows Next Episode card
    assert.equal(
        evaluateNextEpisodeDecision({
            mediaType: 'tv',
            isTrailer: false,
            hasNextAiredEpisode: false,
            currentTimeSec: 1240,
            durationSec: 1250,
            isEnded: false,
            skipData: earlyOutro,
            autoplayNextEpisode: true,
            nextEpisodeToast: true,
        }).visible,
        false
    );
});

test('computeOutroTarget handles heuristic tail and movie credit clamping', () => {
    const target = computeOutroTarget(seg('outro', 'Skip Credits', 5400, 5460), null, 5520);
    assert.equal(target.skipsToPostCredits, true);
    assert.equal(target.seekTargetSec, 5460);

    const movieData: DeluluSkipResponse = {
        found: true,
        tmdb_id: 1726,
        media_type: 'movie',
        season: 0,
        episode: 0,
        segments: [seg('outro', 'Skip Credits', 7000, 7480)],
    };
    // Movie outro ending right at EOF with no post-credits is suppressed
    assert.equal(resolveActiveSkipPill(movieData, 7050, 7480), null);
});

test('fetchDeluluSkip returns null cleanly when baseUrl override is empty', async () => {
    assert.equal(
        await fetchDeluluSkip({ mediaType: 'tv', tmdbId: 1396, season: 1, episode: 1 }, { baseUrl: '' }),
        null
    );
});
