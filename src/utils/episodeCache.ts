import { engineApi, type EpisodeItem, type PlayerMetaPayload, type SeasonItem } from '@delulu/shell';
import { isEpisodeAired } from '../pages/movie_tv_detail/common/episodes/EpisodeCard';
import { usePlayerMetaStore } from '../store/usePlayerMetaStore';

/** Session-only caches shared between PlayerDrawerEpisodes and Next Episode resolution. */
export const seasonsCache = new Map<number, SeasonItem[]>();
export const seasonEpisodesCache = new Map<string, EpisodeItem[]>();

const inFlightSeasons = new Map<number, Promise<SeasonItem[]>>();
const inFlightSeasonEpisodes = new Map<string, Promise<EpisodeItem[]>>();

export function seedEpisodeCachesFromMeta(
    tmdbId: number,
    seasonNumber: number | undefined,
    meta: PlayerMetaPayload | null | undefined
): void {
    if (!meta || !Number.isInteger(tmdbId) || tmdbId <= 0) return;
    if (meta.seasons?.length) {
        seasonsCache.set(tmdbId, meta.seasons);
    }
    if (seasonNumber !== undefined && meta.episodes?.length) {
        const epKey = `${tmdbId}:${seasonNumber}`;
        if (!seasonEpisodesCache.has(epKey)) {
            seasonEpisodesCache.set(epKey, meta.episodes);
        }
    }
}

export async function getOrFetchSeasons(tmdbId: number): Promise<SeasonItem[]> {
    if (!Number.isInteger(tmdbId) || tmdbId <= 0) return [];
    const cached = seasonsCache.get(tmdbId);
    if (cached?.length) return cached;

    const pending = inFlightSeasons.get(tmdbId);
    if (pending) return pending;

    const req = engineApi
        .getDetailsFeed('tv', tmdbId)
        .then((details) => {
            const seasons = details.seasons ?? [];
            if (seasons.length > 0) {
                seasonsCache.set(tmdbId, seasons);
            }
            return seasons;
        })
        .catch(() => [])
        .finally(() => {
            inFlightSeasons.delete(tmdbId);
        });

    inFlightSeasons.set(tmdbId, req);
    return req;
}

export async function getOrFetchSeasonEpisodes(
    tmdbId: number,
    seasonNumber: number
): Promise<EpisodeItem[]> {
    if (!Number.isInteger(tmdbId) || tmdbId <= 0) return [];
    const epKey = `${tmdbId}:${seasonNumber}`;
    const cached = seasonEpisodesCache.get(epKey);
    if (cached) return cached;

    const pending = inFlightSeasonEpisodes.get(epKey);
    if (pending) return pending;

    const req = engineApi
        .getTvSeasonEpisodes(tmdbId, seasonNumber)
        .then((eps) => {
            if (eps.length > 0) {
                seasonEpisodesCache.set(epKey, eps);
            }
            return eps;
        })
        .catch(() => [])
        .finally(() => {
            inFlightSeasonEpisodes.delete(epKey);
        });

    inFlightSeasonEpisodes.set(epKey, req);
    return req;
}

/**
 * Resolves the next aired episode after `(currentSeason, currentEpisode)`, checking
 * `usePlayerMetaStore` + shared caches first to avoid redundant backend/TMDb requests.
 */
export async function resolveNextAiredEpisodeForPlayer(
    tmdbId: number,
    currentSeason: number,
    currentEpisode: number
): Promise<EpisodeItem | null> {
    if (!Number.isInteger(tmdbId) || tmdbId <= 0) return null;

    const metaKey = `tv:${tmdbId}:s${currentSeason}e${currentEpisode}`;
    seedEpisodeCachesFromMeta(tmdbId, currentSeason, usePlayerMetaStore.getState().items[metaKey]);

    const currentSeasonEps = await getOrFetchSeasonEpisodes(tmdbId, currentSeason);
    const sameSeasonNext = [...currentSeasonEps]
        .filter((ep) => ep.episode_number > currentEpisode)
        .sort((a, b) => a.episode_number - b.episode_number)[0];

    if (sameSeasonNext) {
        return isEpisodeAired(sameSeasonNext) ? sameSeasonNext : null;
    }

    // Current episode is the last in currentSeason -> check next regular season's E01
    const seasons = await getOrFetchSeasons(tmdbId);
    const nextSeason = [...seasons]
        .filter((s) => s.season_number > currentSeason && s.episode_count > 0)
        .sort((a, b) => a.season_number - b.season_number)[0];

    if (!nextSeason) return null;

    const nextSeasonEps = await getOrFetchSeasonEpisodes(tmdbId, nextSeason.season_number);
    const firstNextSeasonEp = [...nextSeasonEps].sort(
        (a, b) => a.episode_number - b.episode_number
    )[0];

    if (!firstNextSeasonEp) return null;
    return isEpisodeAired(firstNextSeasonEp) ? firstNextSeasonEp : null;
}
