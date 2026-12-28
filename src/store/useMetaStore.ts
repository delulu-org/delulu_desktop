import { create } from 'zustand';
import {
    delulu,
    engineApi,
    type MetaSliceQueryItem,
    type PopcornmeterRating,
    type TomatometerRating,
} from '@delulu/shell';
import { useAddonStore } from './useAddonStore';

export interface MetaStore {
    // Session in-memory cache: persists across page changes until desktop client reboots
    ratings: Record<string, number | null>; // key: `${media_type}:${tmdb_id}`
    tomatometer: Record<string, TomatometerRating | null>;
    popcornmeter: Record<string, PopcornmeterRating | null>;
    metacriticScores: Record<string, number | null>;
    trailers: Record<string, string[]>; // key: `${media_type}:${tmdb_id}`
    episodeRatings: Record<string, Record<number, number>>; // key: `${media_type}:${tmdb_id}:s${season}`
    imdbIds: Record<string, string | null>; // key: `${media_type}:${tmdb_id}`

    // Selectors
    getRating: (mediaType: string, id: number | string) => number | null | undefined;
    getTomatometer: (mediaType: string, id: number | string) => TomatometerRating | null | undefined;
    getPopcornmeter: (mediaType: string, id: number | string) => PopcornmeterRating | null | undefined;
    getMetacriticScore: (mediaType: string, id: number | string) => number | null | undefined;
    getTrailers: (mediaType: string, id: number | string) => string[] | undefined;
    getEpisodeRating: (
        mediaType: string,
        id: number | string,
        season: number,
        episodeNumber: number
    ) => number | null | undefined;
    getSeasonEpisodeRatings: (
        mediaType: string,
        id: number | string,
        season: number
    ) => Record<number, number> | undefined;

    // Actions
    fetchRatings: (items: MetaSliceQueryItem[]) => Promise<void>;
    fetchTrailers: (items: MetaSliceQueryItem[]) => Promise<Record<string, string[]>>;
    clearMetaStore: () => void;
}

const inFlightRatingKeys = new Set<string>();
const inFlightTrailerKeys = new Set<string>();

const getItemKey = (item: { media_type: string; tmdb_id: number; s?: number }): string =>
    item.s !== undefined ? `${item.media_type}:${item.tmdb_id}:s${item.s}` : `${item.media_type}:${item.tmdb_id}`;

export const useMetaStore = create<MetaStore>((set, get) => ({
    ratings: {},
    tomatometer: {},
    popcornmeter: {},
    metacriticScores: {},
    trailers: {},
    episodeRatings: {},
    imdbIds: {},

    getRating: (mediaType, id) => {
        return get().ratings[`${mediaType}:${id}`];
    },

    getTomatometer: (mediaType, id) => {
        return get().tomatometer[`${mediaType}:${id}`];
    },

    getPopcornmeter: (mediaType, id) => {
        return get().popcornmeter[`${mediaType}:${id}`];
    },

    getMetacriticScore: (mediaType, id) => {
        return get().metacriticScores[`${mediaType}:${id}`];
    },

    getTrailers: (mediaType, id) => {
        return get().trailers[`${mediaType}:${id}`];
    },

    getEpisodeRating: (mediaType, id, season, episodeNumber) => {
        const seasonKey = `${mediaType}:${id}:s${season}`;
        return get().episodeRatings[seasonKey]?.[episodeNumber];
    },

    getSeasonEpisodeRatings: (mediaType, id, season) => {
        const seasonKey = `${mediaType}:${id}:s${season}`;
        return get().episodeRatings[seasonKey];
    },

    fetchRatings: async (items: MetaSliceQueryItem[]) => {
        if (!items || items.length === 0) return;
        if (!useAddonStore.getState().hasMetaAddon()) return;

        const currentRatings = get().ratings;
        const currentEpRatings = get().episodeRatings;

        // Filter out items already cached or currently in-flight
        const missing = items.filter((item) => {
            const titleKey = `${item.media_type}:${item.tmdb_id}`;
            const reqKey = getItemKey(item);

            if (inFlightRatingKeys.has(reqKey)) return false;

            if (item.s !== undefined) {
                // TV Season level request
                return currentEpRatings[reqKey] === undefined;
            } else {
                // Title level request
                return currentRatings[titleKey] === undefined;
            }
        });

        if (missing.length === 0) return;

        missing.forEach((item) => inFlightRatingKeys.add(getItemKey(item)));

        try {
            const res = await delulu.core.meta.getRatings(missing);
            if (res && res.results) {
                const newRatings: Record<string, number | null> = {};
                const newTomatometer: Record<string, TomatometerRating | null> = {};
                const newPopcornmeter: Record<string, PopcornmeterRating | null> = {};
                const newMetacritic: Record<string, number | null> = {};
                const newEpRatings: Record<string, Record<number, number>> = {};
                const newImdbIds: Record<string, string | null> = {};

                for (const r of res.results) {
                    const titleKey = `${r.media_type}:${r.tmdb_id}`;
                    newRatings[titleKey] = r.overall_imdb_rating ?? null;
                    newTomatometer[titleKey] = r.tomatometer ?? null;
                    newPopcornmeter[titleKey] = r.popcornmeter ?? null;
                    newMetacritic[titleKey] = r.metacritic_score ?? null;
                    if (r.imdb_id) newImdbIds[titleKey] = r.imdb_id;

                    if (r.s !== null && r.s !== undefined && r.episode_imdb_ratings) {
                        const seasonKey = `${r.media_type}:${r.tmdb_id}:s${r.s}`;
                        newEpRatings[seasonKey] = r.episode_imdb_ratings;
                    }
                }

                set((state) => ({
                    ratings: { ...state.ratings, ...newRatings },
                    tomatometer: { ...state.tomatometer, ...newTomatometer },
                    popcornmeter: { ...state.popcornmeter, ...newPopcornmeter },
                    metacriticScores: { ...state.metacriticScores, ...newMetacritic },
                    episodeRatings: { ...state.episodeRatings, ...newEpRatings },
                    imdbIds: { ...state.imdbIds, ...newImdbIds },
                }));
            }
        } catch (err) {
            console.warn('[useMetaStore] fetchRatings failed:', err);
        } finally {
            missing.forEach((item) => inFlightRatingKeys.delete(getItemKey(item)));
        }
    },

    fetchTrailers: async (items: MetaSliceQueryItem[]) => {
        if (!items || items.length === 0) return get().trailers;

        const currentTrailers = get().trailers;
        const missing = items
            .slice(0, 5)
            .filter((item) => {
                const key = `${item.media_type}:${item.tmdb_id}`;
                return currentTrailers[key] === undefined && !inFlightTrailerKeys.has(key);
            });

        if (missing.length === 0) return get().trailers;
        missing.forEach((item) => inFlightTrailerKeys.add(`${item.media_type}:${item.tmdb_id}`));

        try {
            const keyResults = await engineApi.getTrailerKeys(missing);
            const ytIds: string[] = [];
            const ytToTitleKeys = new Map<string, string[]>();

            for (const kr of keyResults) {
                const titleKey = `${kr.media_type}:${kr.tmdb_id}`;
                if (kr.video_id) {
                    if (!ytToTitleKeys.has(kr.video_id)) {
                        ytIds.push(kr.video_id);
                        ytToTitleKeys.set(kr.video_id, []);
                    }
                    ytToTitleKeys.get(kr.video_id)!.push(titleKey);
                }
            }

            const newTrailers: Record<string, string[]> = {};
            for (const item of missing) {
                newTrailers[`${item.media_type}:${item.tmdb_id}`] = [];
            }

            if (ytIds.length > 0) {
                const resolved = await delulu.core.trailer.resolve(ytIds);
                for (const res of resolved?.results || []) {
                    if (!res.url) continue;
                    for (const titleKey of ytToTitleKeys.get(res.video_id) || []) {
                        newTrailers[titleKey] = [res.url];
                    }
                }
            }

            set((state) => ({
                trailers: { ...state.trailers, ...newTrailers },
            }));
        } catch (err) {
            console.warn('[useMetaStore] fetchTrailers failed:', err);
        } finally {
            missing.forEach((item) => inFlightTrailerKeys.delete(`${item.media_type}:${item.tmdb_id}`));
        }

        return get().trailers;
    },

    clearMetaStore: () => {
        inFlightRatingKeys.clear();
        inFlightTrailerKeys.clear();
        set({
            ratings: {},
            tomatometer: {},
            popcornmeter: {},
            metacriticScores: {},
            trailers: {},
            episodeRatings: {},
            imdbIds: {},
        });
    },
}));
