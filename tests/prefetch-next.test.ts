import test from 'node:test';
import assert from 'node:assert/strict';
import {
    PREFETCH_CACHE_TTL_MS,
    prefetchNextEpisodeStreams,
    resetPrefetchCacheForTests,
    shouldPrefetchNextEpisode,
} from '../src/utils/prefetch-next.ts';
import type { DeluluSkipResponse } from '../src/utils/delulu-skip.ts';

function tvSkip(outroStart: number, outroEnd: number): DeluluSkipResponse {
    return {
        found: true,
        tmdb_id: 1399,
        media_type: 'tv',
        season: 1,
        episode: 2,
        segments: [{ type: 'outro', label: 'Next Episode', start: outroStart, end: outroEnd }],
    };
}

test('shouldPrefetchNextEpisode respects guards, tail lead, and fallback threshold', () => {
    const base = {
        enabled: true,
        mediaType: 'tv' as const,
        isTrailer: false,
        isVideoReady: true,
        hasNextAiredEpisode: true,
        durationSec: 2400,
    };

    // Tail data: triggers 25s before outro.start (2300 - 25 = 2275)
    assert.equal(shouldPrefetchNextEpisode({ ...base, currentTimeSec: 2270, skipData: tvSkip(2300, 2400) }), false);
    assert.equal(shouldPrefetchNextEpisode({ ...base, currentTimeSec: 2275, skipData: tvSkip(2300, 2400) }), true);

    // No tail data: triggers only at fallback threshold (35s remaining or 96%)
    assert.equal(shouldPrefetchNextEpisode({ ...base, currentTimeSec: 2200, skipData: null }), false);
    assert.equal(shouldPrefetchNextEpisode({ ...base, currentTimeSec: 2365, skipData: null }), true);

    // Guards: disabled setting, movie, trailer, or no next aired episode
    assert.equal(shouldPrefetchNextEpisode({ ...base, enabled: false, currentTimeSec: 2390, skipData: null }), false);
    assert.equal(shouldPrefetchNextEpisode({ ...base, mediaType: 'movie', currentTimeSec: 2390, skipData: null }), false);
    assert.equal(shouldPrefetchNextEpisode({ ...base, isTrailer: true, currentTimeSec: 2390, skipData: null }), false);
    assert.equal(shouldPrefetchNextEpisode({ ...base, hasNextAiredEpisode: false, currentTimeSec: 2390, skipData: null }), false);
});

test('prefetchNextEpisodeStreams deduplicates in-flight calls and re-arms after TTL', async () => {
    resetPrefetchCacheForTests();
    let calls = 0;
    let resolvePending!: () => void;

    const fakeResolve = () =>
        new Promise<void>((res) => {
            calls += 1;
            resolvePending = res;
        });

    const ep = { season_number: 1, episode_number: 3 };
    assert.equal(prefetchNextEpisodeStreams(1399, ep, fakeResolve, 1_000), true);
    // In-flight duplicate suppressed
    assert.equal(prefetchNextEpisodeStreams(1399, ep, fakeResolve, 1_500), false);
    assert.equal(calls, 1);

    resolvePending();
    await new Promise((r) => setTimeout(r, 0));

    // Within 15m TTL -> suppressed
    assert.equal(prefetchNextEpisodeStreams(1399, ep, fakeResolve, Date.now() + 60_000), false);
    assert.equal(calls, 1);

    // Past 15m TTL (e.g. user seeked to outro then back to 0:00 and watched full episode) -> re-arms
    assert.equal(
        prefetchNextEpisodeStreams(1399, ep, fakeResolve, Date.now() + PREFETCH_CACHE_TTL_MS + 1_000),
        true
    );
    assert.equal(calls, 2);
});
