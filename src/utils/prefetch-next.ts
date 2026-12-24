import type { EpisodeItem } from '@delulu/shell';
import {
    findValidPostCredits,
    getPostCreditsEndThresholdSec,
    isAtFallbackEndThreshold,
    MIN_MEDIA_DURATION_SEC,
    type DeluluSkipResponse,
} from './delulu-skip.ts';

const PREFETCH_LEAD_SEC = 25;
// Core caches resolved streams for 20 minutes; re-arm after 15m so seeking back and watching
// the full episode warms the cache again before the real outro.
export const PREFETCH_CACHE_TTL_MS = 15 * 60 * 1000;

export interface PrefetchEvalInput {
    enabled: boolean;
    mediaType: 'movie' | 'tv';
    isTrailer: boolean;
    isVideoReady: boolean;
    hasNextAiredEpisode: boolean;
    currentTimeSec: number;
    durationSec: number;
    skipData: DeluluSkipResponse | null | undefined;
}

const inFlightPrefetches = new Set<string>();
const prefetchedAt = new Map<string, number>();

export function shouldPrefetchNextEpisode(input: PrefetchEvalInput): boolean {
    if (
        !input.enabled ||
        input.mediaType !== 'tv' ||
        input.isTrailer ||
        !input.isVideoReady ||
        !input.hasNextAiredEpisode
    ) {
        return false;
    }

    const durationSec = Number.isFinite(input.durationSec) ? input.durationSec : 0;
    const currentTimeSec = Number.isFinite(input.currentTimeSec) ? input.currentTimeSec : 0;
    if (durationSec < MIN_MEDIA_DURATION_SEC) return false;

    const outro = input.skipData?.found
        ? [...input.skipData.segments].reverse().find((s) => s.type === 'outro') ?? null
        : null;

    if (outro && !(durationSec > 0 && durationSec - outro.end > 180)) {
        const explicitPostCredits = findValidPostCredits(outro, input.skipData!.segments, durationSec);
        const triggerAt = explicitPostCredits
            ? getPostCreditsEndThresholdSec(explicitPostCredits, durationSec)
            : outro.start;
        return currentTimeSec >= Math.max(0, triggerAt - PREFETCH_LEAD_SEC);
    }

    return isAtFallbackEndThreshold(currentTimeSec, durationSec);
}

export function prefetchNextEpisodeStreams(
    tmdbId: string | number,
    nextEpisode: Pick<EpisodeItem, 'season_number' | 'episode_number'>,
    resolveFn: (
        mediaType: string,
        id: string | number,
        season?: number,
        episode?: number
    ) => Promise<unknown>,
    now = Date.now()
): boolean {
    const idStr = String(tmdbId).trim();
    if (!idStr || idStr === '0') return false;

    const key = `tv:${idStr}:s${nextEpisode.season_number}e${nextEpisode.episode_number}`;
    if (inFlightPrefetches.has(key)) return false;

    const lastAt = prefetchedAt.get(key);
    if (lastAt !== undefined && now - lastAt < PREFETCH_CACHE_TTL_MS) {
        return false;
    }

    inFlightPrefetches.add(key);
    void resolveFn('tv', idStr, nextEpisode.season_number, nextEpisode.episode_number)
        .then(() => {
            prefetchedAt.set(key, Date.now());
        })
        .catch(() => {})
        .finally(() => {
            inFlightPrefetches.delete(key);
        });

    return true;
}

export function resetPrefetchCacheForTests(): void {
    inFlightPrefetches.clear();
    prefetchedAt.clear();
}
