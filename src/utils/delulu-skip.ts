// ============================================================================
// Delulu Desktop - DeluluSkip Typed Client & Pure Playback Skip/Next Rules
// Mirrors DeluluSkip Cloudflare Worker schema without any DOM/React coupling.
// ============================================================================

export type SegmentType = 'intro' | 'recap' | 'outro' | 'post_credits' | 'preview';
export type SkipSegmentType = SegmentType;

export interface SkipSegment {
    type: SegmentType;
    label: string;
    start: number;
    end: number;
}

export interface DeluluSkipResponse {
    found: boolean;
    tmdb_id: number;
    media_type: 'movie' | 'tv';
    season: number;
    episode: number;
    segments: SkipSegment[];
}

export interface SkipQueryParams {
    mediaType: 'movie' | 'tv';
    tmdbId: number | string;
    season?: number;
    episode?: number;
}

export interface FetchDeluluSkipOptions {
    baseUrl?: string;
    signal?: AbortSignal;
    timeoutMs?: number;
}

export interface ActiveSkipPill {
    key: string;
    type: Exclude<SkipSegmentType, 'post_credits'>;
    label: string;
    startSec: number;
    endSec: number;
    seekTargetSec: number;
    skipsToPostCredits: boolean;
}

export interface ResolveActiveSkipPillOptions {
    /**
     * Suppresses a duplicate Skip Outro pill when NextEpisodeCard already handles
     * the outro window (TV episode with next aired episode and no post-credits scene).
     */
    suppressOutroForNextEpisode?: boolean;
}

export interface NextEpisodeEvalInput {
    mediaType: 'movie' | 'tv';
    isTrailer: boolean;
    hasNextAiredEpisode: boolean;
    currentTimeSec: number;
    durationSec: number;
    isEnded: boolean;
    skipData: DeluluSkipResponse | null | undefined;
    autoplayNextEpisode: boolean;
    nextEpisodeToast: boolean;
    dismissed?: boolean;
}

export interface NextEpisodeDecision {
    visible: boolean;
    autoPlay: boolean;
    shouldMarkCurrentWatched: boolean;
    triggerReason: 'outro' | 'post_credits_end' | 'fallback_threshold' | 'ended' | 'none';
}

export const DELULU_SKIP_BASE_URL = 'https://delulu-skip.delusion.tech';

const SKIP_TIMEOUT_MS = 4_000;
export const MIN_MEDIA_DURATION_SEC = 120;
const POST_CREDITS_GAP_SEC = 5;
const FALLBACK_REMAINING_SEC = 35;
const FALLBACK_PROGRESS_RATIO = 0.96;

const PILL_PRIORITY: readonly Exclude<SkipSegmentType, 'post_credits'>[] = [
    'recap',
    'intro',
    'preview',
    'outro',
];

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizePositiveInt(value: number | string | undefined): number | null {
    const num = typeof value === 'string' ? Number.parseInt(value, 10) : Number(value);
    if (!Number.isInteger(num) || num <= 0) return null;
    return num;
}

function normalizeNonNegativeInt(value: number | string | undefined): number | null {
    const num = typeof value === 'string' ? Number.parseInt(value, 10) : Number(value);
    if (!Number.isInteger(num) || num < 0) return null;
    return num;
}

function getValidatedTvCoords(params: SkipQueryParams): { id: number; season: number; episode: number } | null {
    const id = normalizePositiveInt(params.tmdbId);
    const season = normalizeNonNegativeInt(params.season);
    const episode = normalizeNonNegativeInt(params.episode);
    if (!id || season === null || episode === null) return null;
    return { id, season, episode };
}

export function buildSkipCacheKey(params: SkipQueryParams): string | null {
    if (params.mediaType === 'movie') {
        const id = normalizePositiveInt(params.tmdbId);
        return id ? `movie:${id}` : null;
    }
    const tv = getValidatedTvCoords(params);
    return tv ? `tv:${tv.id}:s${tv.season}e${tv.episode}` : null;
}

export function buildDeluluSkipUrl(params: SkipQueryParams, baseUrlOverride?: string): string | null {
    const base = (baseUrlOverride ?? DELULU_SKIP_BASE_URL).trim().replace(/\/+$/, '');
    if (!base) return null;

    if (params.mediaType === 'movie') {
        const id = normalizePositiveInt(params.tmdbId);
        return id ? `${base}/skip/movie/${id}` : null;
    }
    const tv = getValidatedTvCoords(params);
    return tv ? `${base}/skip/tv/${tv.id}/${tv.season}/${tv.episode}` : null;
}

const VALID_SEGMENT_TYPES: ReadonlySet<SegmentType> = new Set([
    'intro',
    'recap',
    'outro',
    'post_credits',
    'preview',
]);

function parseSegment(raw: unknown): SkipSegment | null {
    if (!isRecord(raw)) return null;
    const type =
        typeof raw.type === 'string' && VALID_SEGMENT_TYPES.has(raw.type as SegmentType)
            ? (raw.type as SegmentType)
            : null;
    const label = typeof raw.label === 'string' ? raw.label.trim() : '';
    const start = typeof raw.start === 'number' && Number.isFinite(raw.start) ? raw.start : null;
    const end = typeof raw.end === 'number' && Number.isFinite(raw.end) ? raw.end : null;

    if (!type || !label || start === null || end === null || start < 0 || end <= start) {
        return null;
    }

    return {
        type,
        label,
        start,
        end,
    };
}

export function parseDeluluSkipResponse(raw: unknown): DeluluSkipResponse | null {
    if (!isRecord(raw)) return null;
    if (typeof raw.found !== 'boolean') return null;

    const tmdbId = normalizePositiveInt(raw.tmdb_id as number | string | undefined);
    const mediaType = raw.media_type === 'movie' || raw.media_type === 'tv' ? raw.media_type : null;
    if (!tmdbId || !mediaType || !Array.isArray(raw.segments)) return null;

    const segments = raw.segments
        .map(parseSegment)
        .filter((seg): seg is SkipSegment => seg !== null)
        .sort((a, b) => a.start - b.start);

    return {
        found: raw.found && segments.length > 0,
        tmdb_id: tmdbId,
        media_type: mediaType,
        season: normalizeNonNegativeInt(raw.season as number | string | undefined) ?? 0,
        episode: normalizeNonNegativeInt(raw.episode as number | string | undefined) ?? 0,
        segments,
    };
}

export async function fetchDeluluSkip(
    params: SkipQueryParams,
    options?: FetchDeluluSkipOptions
): Promise<DeluluSkipResponse | null> {
    const url = buildDeluluSkipUrl(params, options?.baseUrl);
    if (!url) return null;

    const controller = new AbortController();
    const timeoutMs = options?.timeoutMs ?? SKIP_TIMEOUT_MS;
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    const externalSignal = options?.signal;
    const onExternalAbort = () => controller.abort();
    if (externalSignal) {
        if (externalSignal.aborted) {
            clearTimeout(timer);
            return null;
        }
        externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }

    try {
        const resp = await fetch(url, {
            method: 'GET',
            headers: { Accept: 'application/json' },
            signal: controller.signal,
        });
        if (!resp.ok) return null;
        const json: unknown = await resp.json();
        return parseDeluluSkipResponse(json);
    } catch {
        return null;
    } finally {
        clearTimeout(timer);
        if (externalSignal) {
            externalSignal.removeEventListener('abort', onExternalAbort);
        }
    }
}

export function findValidPostCredits(
    outro: SkipSegment,
    segmentsOrPostCredits: readonly SkipSegment[] | SkipSegment | null | undefined,
    durationSec: number
): SkipSegment | null {
    const candidates = Array.isArray(segmentsOrPostCredits)
        ? segmentsOrPostCredits.filter((s) => s.type === 'post_credits')
        : segmentsOrPostCredits
          ? [segmentsOrPostCredits as SkipSegment]
          : [];

    for (const postCredits of candidates) {
        if (postCredits.start < outro.end) continue;
        if (durationSec > 0 && postCredits.start >= durationSec) continue;
        return postCredits;
    }
    return null;
}

export function computeOutroTarget(
    outro: SkipSegment,
    segmentsOrPostCredits: readonly SkipSegment[] | SkipSegment | null | undefined,
    durationSec: number
): { seekTargetSec: number; skipsToPostCredits: boolean } {
    const explicitScene = findValidPostCredits(outro, segmentsOrPostCredits, durationSec);
    if (explicitScene) {
        return {
            seekTargetSec: explicitScene.start,
            skipsToPostCredits: true,
        };
    }

    const hasPostCreditsTail =
        durationSec > 0 && durationSec - outro.end > POST_CREDITS_GAP_SEC;
    return {
        seekTargetSec: outro.end,
        skipsToPostCredits: hasPostCreditsTail,
    };
}

function defaultPillLabel(
    type: Exclude<SkipSegmentType, 'post_credits'>,
    mediaType: 'movie' | 'tv',
    skipsToPostCredits: boolean
): string {
    switch (type) {
        case 'intro':
            return 'Skip Intro';
        case 'recap':
            return 'Skip Recap';
        case 'preview':
            return 'Skip Preview';
        case 'outro':
            if (mediaType === 'movie') {
                return skipsToPostCredits ? 'Skip to Post-Credits' : 'Skip Credits';
            }
            return skipsToPostCredits ? 'Skip to Post-Credits' : 'Skip Outro';
    }
}

export function resolveActiveSkipPill(
    skipData: DeluluSkipResponse | null | undefined,
    currentTimeSec: number,
    durationSec: number,
    options?: ResolveActiveSkipPillOptions
): ActiveSkipPill | null {
    if (!skipData?.found) return null;
    if (!Number.isFinite(currentTimeSec) || currentTimeSec < 0) return null;
    if (durationSec > 0 && durationSec < MIN_MEDIA_DURATION_SEC) return null;

    for (const type of PILL_PRIORITY) {
        const seg = skipData.segments.find(
            (s) => s.type === type && currentTimeSec >= s.start && currentTimeSec < s.end
        );
        if (!seg) continue;

        const segKey = `${type}:${Math.round(seg.start * 1000)}`;

        if (type === 'outro') {
            const { seekTargetSec, skipsToPostCredits } = computeOutroTarget(
                seg,
                skipData.segments,
                durationSec
            );

            if (
                skipData.media_type === 'movie' &&
                !skipsToPostCredits &&
                durationSec > 0 &&
                seg.end >= durationSec - 2
            ) {
                continue;
            }

            if (
                skipData.media_type === 'tv' &&
                !skipsToPostCredits &&
                options?.suppressOutroForNextEpisode
            ) {
                continue;
            }

            return {
                key: segKey,
                type,
                label: defaultPillLabel(type, skipData.media_type, skipsToPostCredits),
                startSec: seg.start,
                endSec: seg.end,
                seekTargetSec,
                skipsToPostCredits,
            };
        }

        return {
            key: segKey,
            type,
            label: seg.label || defaultPillLabel(type, skipData.media_type, false),
            startSec: seg.start,
            endSec: seg.end,
            seekTargetSec: seg.end,
            skipsToPostCredits: false,
        };
    }

    return null;
}

export function isAtFallbackEndThreshold(currentTimeSec: number, durationSec: number): boolean {
    if (!(durationSec > MIN_MEDIA_DURATION_SEC)) return false;
    return (
        durationSec - currentTimeSec <= FALLBACK_REMAINING_SEC ||
        currentTimeSec / durationSec >= FALLBACK_PROGRESS_RATIO
    );
}

export function getPostCreditsEndThresholdSec(
    postCredits: SkipSegment,
    durationSec: number
): number {
    const fallbackStart = Math.min(
        Math.max(0, durationSec - FALLBACK_REMAINING_SEC),
        durationSec * FALLBACK_PROGRESS_RATIO
    );
    return Math.max(postCredits.end, fallbackStart);
}

const NO_NEXT_EPISODE: NextEpisodeDecision = {
    visible: false,
    autoPlay: false,
    shouldMarkCurrentWatched: false,
    triggerReason: 'none',
};

export function evaluateNextEpisodeDecision(input: NextEpisodeEvalInput): NextEpisodeDecision {
    if (input.mediaType !== 'tv' || input.isTrailer || !input.hasNextAiredEpisode) {
        return NO_NEXT_EPISODE;
    }

    const durationSec = Number.isFinite(input.durationSec) ? input.durationSec : 0;
    const currentTimeSec = Number.isFinite(input.currentTimeSec) ? input.currentTimeSec : 0;
    if (!input.isEnded && durationSec < MIN_MEDIA_DURATION_SEC) {
        return NO_NEXT_EPISODE;
    }

    let triggerReason: NextEpisodeDecision['triggerReason'] = 'none';

    const outro =
        input.skipData?.found
            ? [...input.skipData.segments].reverse().find((s) => s.type === 'outro') ?? null
            : null;

    if (input.isEnded) {
        triggerReason = 'ended';
    } else if (input.skipData?.found && outro) {
        const explicitPostCredits = findValidPostCredits(
            outro,
            input.skipData.segments,
            durationSec
        );
        const earlyOutroGap = durationSec > 0 && durationSec - outro.end > 180;

        if (explicitPostCredits) {
            const postCreditsDoneAt = getPostCreditsEndThresholdSec(explicitPostCredits, durationSec);
            if (currentTimeSec >= postCreditsDoneAt) {
                triggerReason = 'post_credits_end';
            }
        } else if (earlyOutroGap) {
            if (isAtFallbackEndThreshold(currentTimeSec, durationSec)) {
                triggerReason = 'fallback_threshold';
            }
        } else if (currentTimeSec >= outro.start) {
            triggerReason = 'outro';
        }
    } else if (isAtFallbackEndThreshold(currentTimeSec, durationSec)) {
        triggerReason = 'fallback_threshold';
    }

    if (triggerReason === 'none') {
        return NO_NEXT_EPISODE;
    }

    const dismissed = Boolean(input.dismissed);
    const shouldShow =
        !dismissed && (input.autoplayNextEpisode || input.nextEpisodeToast || input.isEnded);
    const hasVerifiedEndBoundary =
        triggerReason === 'outro' || triggerReason === 'post_credits_end' || triggerReason === 'ended';

    return {
        visible: shouldShow,
        autoPlay: !dismissed && input.autoplayNextEpisode && hasVerifiedEndBoundary,
        shouldMarkCurrentWatched: true,
        triggerReason,
    };
}
