// ============================================================================
// Delulu Continue Watching & Up Next Domain Logic (Pure TypeScript)
// Platform-agnostic: portable directly to React Native / Mobile.
// ============================================================================

import type {
    ContinueWatchingRecord,
    DetailsPayload,
    EpisodeItem,
    WatchedHistoryItem,
} from '@delulu/shell';

export interface NextEpisodeTarget {
    season: number;
    episode: number;
}

export interface MergedContinueWatchingCandidate {
    kind: 'resume' | 'up_next';
    tmdb_id: number;
    media_type: 'movie' | 'tv';
    season_number?: number;
    episode_number?: number;
    current_time_sec: number;
    duration_sec: number;
    progress_percentage: number;
    updated_at: number;
}

export function isAirDateReleased(airDate?: string | null, nowMs: number = Date.now()): boolean {
    if (!airDate || !airDate.trim()) return true;
    try {
        const releaseMs = new Date(`${airDate.trim()}T00:00:00Z`).getTime();
        if (Number.isNaN(releaseMs)) return true;
        return releaseMs <= nowMs;
    } catch {
        return true;
    }
}

/**
 * Resolves the next aired episode after `(currentSeason, currentEpisode)` for a TV show.
 * Checks remaining episodes in the current season first, then rolls over to the next
 * aired main season (`season_number > currentSeason`).
 */
export async function resolveNextAiredEpisode(
    tvId: number,
    currentSeason: number,
    currentEpisode: number,
    fetchEpisodes: (tvId: number, seasonNumber: number) => Promise<EpisodeItem[]>,
    fetchDetails: (mediaType: 'tv', tvId: number) => Promise<DetailsPayload>
): Promise<NextEpisodeTarget | null> {
    if (tvId <= 0 || currentSeason <= 0 || currentEpisode <= 0) return null;

    try {
        const currentSeasonEps = await fetchEpisodes(tvId, currentSeason);
        const nextInSameSeason = [...currentSeasonEps]
            .filter((ep) => ep.episode_number > currentEpisode && isAirDateReleased(ep.air_date))
            .sort((a, b) => a.episode_number - b.episode_number)[0];

        if (nextInSameSeason) {
            return { season: currentSeason, episode: nextInSameSeason.episode_number };
        }

        const details = await fetchDetails('tv', tvId);
        const laterSeasons = (details.seasons || [])
            .filter((s) => s.season_number > currentSeason && s.episode_count > 0)
            .sort((a, b) => a.season_number - b.season_number);

        for (const season of laterSeasons) {
            const seasonEps = await fetchEpisodes(tvId, season.season_number);
            const firstAired = [...seasonEps]
                .filter((ep) => ep.episode_number > 0 && isAirDateReleased(ep.air_date))
                .sort((a, b) => a.episode_number - b.episode_number)[0];

            if (firstAired) {
                return { season: season.season_number, episode: firstAired.episode_number };
            }
        }
    } catch (err) {
        console.warn(`[continueWatching] Failed resolving next episode for tv:${tvId}`, err);
    }

    return null;
}

/**
 * Merges in-progress `continue_watching` rows with `watch_history` rows.
 * - Movies come strictly from `continue_watching`.
 * - For TV shows, compares `continue_watching.updated_at` vs the latest `watch_history.watched_at`:
 *   - If `continue_watching` is newer -> 'resume'.
 *   - If `watch_history` is newer (or equal), latest entry is a specific episode (`s > 0, e > 0`),
 *     and `!up_next_dismissed` -> 'up_next' candidate (seed `(s, e)` to resolve `e+1`).
 */
export function mergeContinueWatchingWithHistory(
    cwRecords: ContinueWatchingRecord[],
    historyItems: WatchedHistoryItem[]
): MergedContinueWatchingCandidate[] {
    const cwMap = new Map<string, ContinueWatchingRecord>();
    for (const rec of cwRecords) {
        const key = `${rec.media_type}:${rec.tmdb_id}`;
        const prev = cwMap.get(key);
        if (!prev || rec.updated_at > prev.updated_at) {
            cwMap.set(key, rec);
        }
    }

    // Track the most recent watch_history event per TV show (including title/season events so
    // manually marking an entire show watched suppresses stale episode Up Next).
    const latestTvHistory = new Map<string, WatchedHistoryItem>();
    for (const item of historyItems) {
        if (item.media_type !== 'tv' || item.completed === false || item.season_number === 0) continue;
        const key = `tv:${Number(item.tmdb_id)}`;
        const prev = latestTvHistory.get(key);
        if (!prev) {
            latestTvHistory.set(key, item);
            continue;
        }
        const isNewer =
            item.watched_at > prev.watched_at ||
            (item.watched_at === prev.watched_at &&
                ((item.season_number ?? -1) > (prev.season_number ?? -1) ||
                    ((item.season_number ?? -1) === (prev.season_number ?? -1) &&
                        (item.episode_number ?? -1) > (prev.episode_number ?? -1))));
        if (isNewer) {
            latestTvHistory.set(key, item);
        }
    }

    const candidates: MergedContinueWatchingCandidate[] = [];
    const seenKeys = new Set<string>();

    for (const [key, cw] of cwMap.entries()) {
        if (cw.media_type === 'tv') {
            const hist = latestTvHistory.get(key);
            if (hist && hist.watched_at >= cw.updated_at) {
                // Watch history is newer: handled in the Up Next pass below
                continue;
            }
        }
        seenKeys.add(key);
        candidates.push({
            kind: 'resume',
            tmdb_id: cw.tmdb_id,
            media_type: cw.media_type,
            season_number: cw.season_number > 0 ? cw.season_number : undefined,
            episode_number: cw.episode_number > 0 ? cw.episode_number : undefined,
            current_time_sec: cw.current_time_sec,
            duration_sec: cw.duration_sec,
            progress_percentage: cw.progress_percentage,
            updated_at: cw.updated_at,
        });
    }

    for (const [key, hist] of latestTvHistory.entries()) {
        if (seenKeys.has(key)) continue;
        if (hist.up_next_dismissed) continue;

        const s = hist.season_number ?? -1;
        const e = hist.episode_number ?? -1;
        // Skip title-level (-1, -1) or season-only (s > 0, -1) rows as Up Next seeds
        if (s <= 0 || e <= 0) continue;

        candidates.push({
            kind: 'up_next',
            tmdb_id: Number(hist.tmdb_id),
            media_type: 'tv',
            season_number: s,
            episode_number: e,
            current_time_sec: 0,
            duration_sec: 0,
            progress_percentage: 0,
            updated_at: hist.watched_at,
        });
    }

    return candidates.sort((a, b) => b.updated_at - a.updated_at);
}

export interface TvTargetResolution {
    season: number;
    episode: number | null;
    mode: 'resume' | 'up_next' | 'play';
}

export function resolveTvTargetEpisode(
    validSeasons: ReadonlyArray<{ season_number: number; episode_count: number }>,
    cwItem?: { isNextUp?: boolean; season_number?: number; episode_number?: number } | null,
    watched?: { seasons?: number[]; episodes?: Record<string, number[]> } | null,
    seasonEpisodes?: ReadonlyArray<{ episode_number: number; air_date?: string | null }>
): TvTargetResolution {
    const firstSeason = validSeasons.find((s) => s.season_number > 0) || validSeasons[0];
    const isCandidateReleased = (epNumber: number) => {
        const epMeta = seasonEpisodes?.find((ep) => ep.episode_number === epNumber);
        return !epMeta || isAirDateReleased(epMeta.air_date);
    };

    if (cwItem?.season_number && cwItem.season_number > 0 && cwItem.episode_number && cwItem.episode_number > 0) {
        if (cwItem.isNextUp && !isCandidateReleased(cwItem.episode_number)) {
            return { season: firstSeason?.season_number ?? 1, episode: null, mode: 'play' };
        }
        return {
            season: cwItem.season_number,
            episode: cwItem.episode_number,
            mode: cwItem.isNextUp ? 'up_next' : 'resume',
        };
    }

    if (watched && validSeasons.length > 0) {
        let maxS = -1;
        let maxE = -1;
        for (const s of validSeasons) {
            if (watched.seasons?.includes(s.season_number)) {
                if (s.season_number > maxS || (s.season_number === maxS && s.episode_count > maxE)) {
                    maxS = s.season_number;
                    maxE = s.episode_count;
                }
            }
            const eps = watched.episodes?.[String(s.season_number)] || [];
            for (const ep of eps) {
                if (ep > 0 && (s.season_number > maxS || (s.season_number === maxS && ep > maxE))) {
                    maxS = s.season_number;
                    maxE = ep;
                }
            }
        }
        if (maxS > 0 && maxE > 0) {
            const idx = validSeasons.findIndex((s) => s.season_number === maxS);
            const curSeason = idx >= 0 ? validSeasons[idx] : undefined;
            if (curSeason && maxE < curSeason.episode_count) {
                const nextEp = maxE + 1;
                return isCandidateReleased(nextEp)
                    ? { season: maxS, episode: nextEp, mode: 'up_next' }
                    : { season: firstSeason?.season_number ?? 1, episode: null, mode: 'play' };
            }
            const nextSeason = idx >= 0 ? validSeasons[idx + 1] : undefined;
            if (nextSeason) {
                return isCandidateReleased(1)
                    ? { season: nextSeason.season_number, episode: 1, mode: 'up_next' }
                    : { season: firstSeason?.season_number ?? 1, episode: null, mode: 'play' };
            }
        }
    }

    return { season: firstSeason?.season_number ?? 1, episode: null, mode: 'play' };
}
