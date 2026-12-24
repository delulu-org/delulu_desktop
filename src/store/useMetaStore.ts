import { create } from 'zustand';
import { delulu, type MetaSliceQueryItem } from '@delulu/shell';
import { useAddonStore } from './useAddonStore';

export interface MetaStore {
    // Session in-memory cache: persists across page changes until desktop client reboots
    ratings: Record<string, number | null>; // key: `${media_type}:${tmdb_id}`
    trailers: Record<string, string[]>; // key: `${media_type}:${tmdb_id}`
    episodeRatings: Record<string, Record<number, number>>; // key: `${media_type}:${tmdb_id}:s${season}`
    imdbIds: Record<string, string | null>; // key: `${media_type}:${tmdb_id}`

    // Selectors
    getRating: (mediaType: string, id: number | string) => number | null | undefined;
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
    trailers: {},
    episodeRatings: {},
    imdbIds: {},

    getRating: (mediaType, id) => {
        return get().ratings[`${mediaType}:${id}`];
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
                const newEpRatings: Record<string, Record<number, number>> = {};
                const newImdbIds: Record<string, string | null> = {};

                for (const r of res.results) {
                    const titleKey = `${r.media_type}:${r.tmdb_id}`;
                    newRatings[titleKey] = r.overall_imdb_rating ?? null;
                    if (r.imdb_id) newImdbIds[titleKey] = r.imdb_id;

                    if (r.s !== null && r.s !== undefined && r.episode_imdb_ratings) {
                        const seasonKey = `${r.media_type}:${r.tmdb_id}:s${r.s}`;
                        newEpRatings[seasonKey] = r.episode_imdb_ratings;
                    }
                }

                set((state) => ({
                    ratings: { ...state.ratings, ...newRatings },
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
        if (!items || items.length === 0) return {};
        if (!useAddonStore.getState().hasMetaAddon()) return {};

        const currentTrailers = get().trailers;

        const missing = items.filter((item) => {
            const key = `${item.media_type}:${item.tmdb_id}`;
            return currentTrailers[key] === undefined && !inFlightTrailerKeys.has(key);
        });

        if (missing.length > 0) {
            missing.forEach((item) => inFlightTrailerKeys.add(`${item.media_type}:${item.tmdb_id}`));

            try {
                const res = await delulu.core.meta.getTrailers(missing);
                if (res && res.results) {
                    const newTrailers: Record<string, string[]> = {};
                    for (const r of res.results) {
                        newTrailers[`${r.media_type}:${r.tmdb_id}`] = r.trailers || [];
                    }

                    // For any requested items not returned, mark empty array to prevent loops
                    for (const m of missing) {
                        const k = `${m.media_type}:${m.tmdb_id}`;
                        if (newTrailers[k] === undefined) {
                            newTrailers[k] = [];
                        }
                    }

                    set((state) => ({
                        trailers: { ...state.trailers, ...newTrailers },
                    }));
                }
            } catch (err) {
                console.warn('[useMetaStore] fetchTrailers failed:', err);
            } finally {
                missing.forEach((item) => inFlightTrailerKeys.delete(`${item.media_type}:${item.tmdb_id}`));
            }
        }

        return get().trailers;
    },

    clearMetaStore: () => {
        inFlightRatingKeys.clear();
        inFlightTrailerKeys.clear();
        set({ ratings: {}, trailers: {}, episodeRatings: {}, imdbIds: {} });
    },
}));
