// ============================================================================
// Delulu Desktop - Stream Selector & Quality Ranking Engine
// 1-to-1 Typed Core Domain Mapping & Deterministic Quality Ranking Engine
// ============================================================================

import type {
    StreamItem,
    ProfilePreferences,
    PreferredResolution,
    PreferredStreamType,
    ResolutionFallbackMode,
} from '@delulu/shell';

/**
 * 1-to-1 Typed representation of Core's UiStreamItem
 */
export interface TypedStream {
    title: string;
    addonName: string;
    streamType: 'direct' | 'torrent';
    playbackUrl?: string;
    infoHash?: string;
    fileIdx?: number;
    seeders?: number;
    resolution: PreferredResolution | 'unknown';
    mediaFormat?: string;
    codec?: string;
    hdrFormat?: string;
    audioFormat?: string;
    audioLanguages: string[];
    sizeGb?: number;
    formattedSize?: string;
    raw: StreamItem;
}

export interface RankedStream {
    stream: StreamItem;
    typed: TypedStream;
    score: number;
    isRecommended: boolean;
    parsedResolution: PreferredResolution | 'unknown';
    parsedSeeders: number;
    isTorrent: boolean;
}

export const RESOLUTION_TIERS: PreferredResolution[] = [
    '4k',
    '1440p',
    '1080p',
    '720p',
    '480p',
    '360p',
];

/**
 * Parses Core StreamItem strictly 1-to-1 into typed domain model without regex scraping or guessing.
 */
export function parseCoreStream(stream: StreamItem): TypedStream {
    const rawRes = stream.resolution?.trim().toLowerCase();
    let resolution: PreferredResolution | 'unknown' = 'unknown';
    if (rawRes === '4k' || rawRes === '2160p' || rawRes === 'uhd') resolution = '4k';
    else if (rawRes === '1440p' || rawRes === '2k' || rawRes === 'qhd') resolution = '1440p';
    else if (rawRes === '1080p' || rawRes === 'fhd') resolution = '1080p';
    else if (rawRes === '720p' || rawRes === 'hd') resolution = '720p';
    else if (rawRes === '480p' || rawRes === 'sd') resolution = '480p';
    else if (rawRes === '360p') resolution = '360p';

    const isTor =
        stream.stream_type === 'torrent' ||
        Boolean(stream.info_hash && stream.info_hash.trim().length > 0);

    const formattedSize =
        stream.formatted_size ||
        (typeof stream.size_gb === 'number' && stream.size_gb > 0
            ? stream.size_gb >= 1.0
                ? `${stream.size_gb.toFixed(2)} GB`
                : `${Math.round(stream.size_gb * 1024)} MB`
            : undefined);

    return {
        title: stream.title || stream.name || 'Untitled',
        addonName: stream.addon_name || stream.name || '',
        streamType: isTor ? 'torrent' : 'direct',
        playbackUrl: stream.playback_url || stream.url,
        infoHash: stream.info_hash || undefined,
        fileIdx: stream.file_idx ?? undefined,
        seeders: typeof stream.seeders === 'number' ? stream.seeders : undefined,
        resolution,
        mediaFormat: stream.media_format || undefined,
        codec: stream.codec || undefined,
        hdrFormat: stream.hdr_format || undefined,
        audioFormat: stream.audio_format || undefined,
        audioLanguages: Array.isArray(stream.audio_languages) ? stream.audio_languages : [],
        sizeGb: typeof stream.size_gb === 'number' ? stream.size_gb : undefined,
        formattedSize,
        raw: stream,
    };
}

// 1-liner backward compatibility facades
export const parseResolution = (stream: StreamItem): PreferredResolution | 'unknown' =>
    parseCoreStream(stream).resolution;

export const parseSeeders = (stream: StreamItem): number =>
    parseCoreStream(stream).seeders ?? 0;

export const isTorrentStream = (stream: StreamItem): boolean =>
    parseCoreStream(stream).streamType === 'torrent';

/**
 * Computes distance score for resolution matching given preferred resolution and fallback mode.
 */
function computeResolutionScore(
    actual: PreferredResolution | 'unknown',
    target: PreferredResolution,
    fallbackMode: ResolutionFallbackMode
): number {
    if (actual === 'unknown') return 1000;
    if (actual === target) return 10000;

    const targetIdx = RESOLUTION_TIERS.indexOf(target);
    const actualIdx = RESOLUTION_TIERS.indexOf(actual);

    if (targetIdx === -1 || actualIdx === -1) return 1000;

    const isLower = actualIdx > targetIdx; // higher index means lower resolution in RESOLUTION_TIERS

    if (fallbackMode === 'lower') {
        if (isLower) {
            // Prioritize closest lower resolution: distance 1 = 8000, distance 2 = 6000, etc.
            const distance = actualIdx - targetIdx;
            return Math.max(1000, 9000 - distance * 1500);
        } else {
            // Higher than preferred when fallback is 'lower': strict 0 score so it never outranks lower tiers
            return 0;
        }
    } else {
        // Fallback is 'higher'
        if (!isLower) {
            // Prioritize closest higher resolution: distance 1 = 8000, distance 2 = 6000, etc.
            const distance = targetIdx - actualIdx;
            return Math.max(1000, 9000 - distance * 1500);
        } else {
            // Lower than preferred when fallback is 'higher': strict 0 score so it never outranks higher tiers
            return 0;
        }
    }
}

/**
 * Evaluates, scores and ranks stream candidates according to user preferences.
 */
export function rankStreams(
    streams: StreamItem[],
    preferences: Partial<ProfilePreferences>
): RankedStream[] {
    if (!streams || streams.length === 0) return [];

    const targetRes = preferences.preferred_resolution || '1080p';
    const fallbackMode = preferences.resolution_fallback_mode || 'lower';
    const streamTypePref: PreferredStreamType = preferences.preferred_stream_type || 'auto';
    const deadGuard = preferences.dead_torrent_guard ?? true;
    const minSeeders = preferences.torrent_min_seeders ?? 5;

    // 1. Keep all candidates with valid targets (never destructively filter out streams from manual picker/drawer)
    const candidates = streams.filter((stream) => Boolean(stream.url || stream.playback_url || stream.info_hash));

    // 2. Score candidates strictly using 1-to-1 typed Core data
    const scored: RankedStream[] = candidates.map((stream) => {
        const typed = parseCoreStream(stream);
        const seeds = typed.seeders ?? 0;
        const isTorrent = typed.streamType === 'torrent';

        let score = 0;

        // Resolution score (up to 10000)
        score += computeResolutionScore(typed.resolution, targetRes, fallbackMode);

        // Protocol preference score
        if (streamTypePref === 'http') {
            if (!isTorrent) score += 5000;
        } else if (streamTypePref === 'torrent') {
            if (isTorrent) score += 5000;
        } else {
            // 'auto': Direct HTTP gets high reliability base; healthy torrents scale with seeders
            if (!isTorrent) {
                score += 3500;
            } else {
                score += Math.min(seeds * 20, 4500);
            }
        }

        // Swarm health tie-breaker for torrents
        if (isTorrent) {
            score += Math.min(seeds * 10, 2000);
        }

        // Dead torrent guard: heavily penalize torrents below min seeders so auto-picker avoids them without hiding them from manual picker
        if (isTorrent && deadGuard && seeds < minSeeders) {
            score = 0;
        }

        // Codec bonuses directly from typed codec
        if (typed.codec) {
            const c = typed.codec.toLowerCase();
            if (c.includes('hevc') || c.includes('h265') || c.includes('av1')) score += 150;
        }

        // HDR bonuses directly from typed hdr_format
        if (typed.hdrFormat) {
            score += 100;
        }

        // Audio format bonuses directly from typed audio_format
        if (typed.audioFormat) {
            score += 50;
        }

        return {
            stream,
            typed,
            score,
            isRecommended: false,
            parsedResolution: typed.resolution,
            parsedSeeders: seeds,
            isTorrent,
        };
    });

    // Sort descending by score
    scored.sort((a, b) => b.score - a.score);

    if (scored.length > 0) {
        scored[0].isRecommended = true;
    }

    return scored;
}

function getImmediateFallbackTier(
    targetRes: PreferredResolution,
    fallbackMode: ResolutionFallbackMode
): PreferredResolution | null {
    const targetIdx = RESOLUTION_TIERS.indexOf(targetRes);
    if (targetIdx === -1) return null;
    if (fallbackMode === 'lower') {
        return targetIdx + 1 < RESOLUTION_TIERS.length ? RESOLUTION_TIERS[targetIdx + 1] : null;
    }
    return targetIdx - 1 >= 0 ? RESOLUTION_TIERS[targetIdx - 1] : null;
}

function pickFromRanked(
    ranked: RankedStream[],
    failedKeys: Set<string> | null,
    preferences: Partial<ProfilePreferences>
): StreamItem | null {
    if (!ranked || ranked.length === 0) return null;

    const targetRes = preferences.preferred_resolution || '1080p';
    const fallbackMode = preferences.resolution_fallback_mode || 'lower';
    const fallbackRes = getImmediateFallbackTier(targetRes, fallbackMode);
    const deadGuard = preferences.dead_torrent_guard ?? true;

    const isUntried = (r: RankedStream) => !failedKeys || !failedKeys.has(getStreamKey(r.stream));

    // Phase 1: Candidates of the EXACT target resolution (score > 0 preferred, or highest if deadGuard disabled)
    let firstTarget: RankedStream | undefined;
    for (const r of ranked) {
        if (r.parsedResolution !== targetRes || !isUntried(r)) continue;
        if (!firstTarget) firstTarget = r;
        if (r.score > 0) return r.stream;
    }
    if (!deadGuard && firstTarget) return firstTarget.stream;

    // Phase 2: Immediate fallback resolution tier (the last guard)
    if (fallbackRes) {
        let firstFallback: RankedStream | undefined;
        for (const r of ranked) {
            if (r.parsedResolution !== fallbackRes || !isUntried(r)) continue;
            if (!firstFallback) firstFallback = r;
            if (r.score > 0) return r.stream;
        }
        if (!deadGuard && firstFallback) return firstFallback.stream;
    }

    return null;
}

/**
 * Returns the highest-ranked stream that strictly matches the user's exact target preferences
 * (exact resolution, preferred transport when set, and healthy seeder guard) for early SSE auto-play.
 * Never returns a fallback resolution tier while addons are still streaming.
 */
export function findPreferredEarlyMatch(
    ranked: RankedStream[],
    preferences: Partial<ProfilePreferences>
): StreamItem | null {
    if (!ranked || ranked.length === 0) return null;

    const targetRes = preferences.preferred_resolution || '1080p';
    const streamTypePref: PreferredStreamType = preferences.preferred_stream_type || 'auto';
    const minSeeders = preferences.torrent_min_seeders ?? 5;

    for (const r of ranked) {
        if (r.score <= 0 || r.parsedResolution !== targetRes) continue;
        if (streamTypePref === 'http' && r.isTorrent) continue;
        if (streamTypePref === 'torrent' && !r.isTorrent) continue;
        if (streamTypePref === 'auto' && r.isTorrent && r.parsedSeeders < minSeeders) continue;
        return r.stream;
    }
    return null;
}

/**
 * Selects the absolute best stream for 0-click auto-playback.
 */
export function selectBestStream(
    streams: StreamItem[],
    preferences: Partial<ProfilePreferences>,
    preRanked?: RankedStream[]
): StreamItem | null {
    if (!streams || streams.length === 0) return null;
    const ranked = preRanked && preRanked.length > 0 ? preRanked : rankStreams(streams, preferences);
    return pickFromRanked(ranked, null, preferences);
}

/**
 * Canonical unique key for deduplicating and tracking stream items.
 */
export function getStreamKey(stream: StreamItem): string {
    if (stream.url && stream.url.trim().length > 0) {
        return stream.url.trim();
    }
    if (stream.playback_url && stream.playback_url.trim().length > 0) {
        return stream.playback_url.trim();
    }
    if (stream.info_hash && stream.info_hash.trim().length > 0) {
        return `${stream.info_hash.trim().toLowerCase()}:${stream.file_idx ?? 0}`;
    }
    return `${stream.name || ''}:${stream.title || ''}`;
}

/**
 * Selects the next viable fallback stream when a stream fails.
 * Reuses pre-ranked streams when provided to avoid re-parsing and re-sorting on every retry.
 */
export function selectNextFallbackStream(
    allStreams: StreamItem[],
    failedKeys: Set<string>,
    _currentStream: StreamItem | null,
    preferences: Partial<ProfilePreferences>,
    preRanked?: RankedStream[]
): StreamItem | null {
    if (!allStreams || allStreams.length === 0) return null;
    const ranked = preRanked && preRanked.length > 0 ? preRanked : rankStreams(allStreams, preferences);
    return pickFromRanked(ranked, failedKeys, preferences);
}
