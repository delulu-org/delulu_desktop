import { create } from 'zustand';
import { delulu, engineApi, type MediaCard } from '@delulu/shell';

function toMediaCard(item: any): MediaCard {
    return {
        id: Number(item.id),
        title: item.title ?? item.name ?? '',
        poster_path: item.poster_path ?? null,
        backdrop_path: null,
        media_type: item.media_type ?? 'movie',
        release_year:
            item.release_year ??
            (item.first_air_date
                ? item.first_air_date.substring(0, 4)
                : item.release_date
                ? item.release_date.substring(0, 4)
                : null),
        rating: item.rating ?? item.vote_average ?? null,
        overview: null,
        genres: [],
        logo_url: null,
    };
}

export interface LibraryStore {
    // In-memory O(1) Sets of saved IDs (e.g. "movie:550", "tv:1399")
    watchlistIds: Set<string>;
    favoriteIds: Set<string>;
    watchedIds: Set<string>;
    isInitialized: boolean;

    // Hydrated MediaCards for the Library page
    watchlistCards: MediaCard[];
    favoriteCards: MediaCard[];
    watchedCards: MediaCard[];
    isLoadingCards: boolean;
    hasFetchedLibrary: boolean;

    // Core actions
    initLibrary: () => Promise<void>;
    clearLibrary: () => void;

    // 0ms Optimistic Watchlist & Favorite Toggles
    toggleWatchlist: (
        item: MediaCard | { media_type: string; id: number | string; [key: string]: any }
    ) => Promise<boolean>;
    toggleFavorite: (
        item: MediaCard | { media_type: string; id: number | string; [key: string]: any }
    ) => Promise<boolean>;

    // Unified Library Page Cards Fetcher (one network call for watchlist, favorites & title-level watched)
    fetchLibraryCards: (
        limit?: number,
        offset?: number,
        force?: boolean
    ) => Promise<{ watchlist: MediaCard[]; favorites: MediaCard[]; watched: MediaCard[] }>;

    // One-way sync called by useWatchingStore when title-level watched state changes
    syncTitleWatched: (
        mediaType: 'movie' | 'tv' | string,
        tmdbId: number,
        watched: boolean,
        itemSeed?: Partial<MediaCard>
    ) => void;
}

let inFlightIdsFetch: Promise<void> | null = null;
let inFlightCardsFetch: Promise<{ watchlist: MediaCard[]; favorites: MediaCard[]; watched: MediaCard[] }> | null = null;

export const useLibraryStore = create<LibraryStore>((set, get) => ({
    watchlistIds: new Set<string>(),
    favoriteIds: new Set<string>(),
    watchedIds: new Set<string>(),
    isInitialized: false,
    watchlistCards: [],
    favoriteCards: [],
    watchedCards: [],
    isLoadingCards: false,
    hasFetchedLibrary: false,

    initLibrary: async () => {
        if (inFlightIdsFetch) return inFlightIdsFetch;
        inFlightIdsFetch = (async () => {
            try {
                const res = await delulu.core.library.getIds();
                if (res && res.ok) {
                    set({
                        watchlistIds: new Set<string>(res.watchlist || []),
                        favoriteIds: new Set<string>(res.favorites || []),
                        watchedIds: new Set<string>(res.watched || []),
                        isInitialized: true,
                        hasFetchedLibrary: false,
                    });
                }
            } catch (err) {
                console.warn('[useLibraryStore] Failed to initialize library IDs:', err);
            } finally {
                inFlightIdsFetch = null;
            }
        })();
        return inFlightIdsFetch;
    },

    clearLibrary: () => {
        inFlightIdsFetch = null;
        inFlightCardsFetch = null;
        set({
            watchlistIds: new Set<string>(),
            favoriteIds: new Set<string>(),
            watchedIds: new Set<string>(),
            watchlistCards: [],
            favoriteCards: [],
            watchedCards: [],
            isLoadingCards: false,
            hasFetchedLibrary: false,
            isInitialized: false,
        });
    },

    toggleWatchlist: async (item) => {
        const key = `${item.media_type}:${item.id}`;
        const previousState = get().watchlistIds.has(key);
        const nextState = !previousState;
        const card = toMediaCard(item);

        set((state) => {
            const nextSet = new Set(state.watchlistIds);
            let nextCards = state.watchlistCards;
            if (nextState) {
                nextSet.add(key);
                if (!nextCards.some((c) => c.id === card.id && c.media_type === card.media_type)) {
                    nextCards = [card, ...nextCards];
                }
            } else {
                nextSet.delete(key);
                nextCards = state.watchlistCards.filter(
                    (c) => !(c.id === Number(item.id) && c.media_type === item.media_type)
                );
            }
            return {
                watchlistIds: nextSet,
                watchlistCards: nextCards,
            };
        });

        if (nextState && (!card.title || !card.poster_path)) {
            engineApi
                .getMediaCard(card.media_type, card.id)
                .then((hydrated) => {
                    set((s) => ({
                        watchlistCards: s.watchlistCards.map((c) =>
                            c.id === card.id && c.media_type === card.media_type ? hydrated : c
                        ),
                    }));
                })
                .catch(() => {});
        }

        try {
            if (previousState) {
                await delulu.core.library.removeFromWatchlist(item.media_type, String(item.id));
            } else {
                await delulu.core.library.addToWatchlist(item.media_type, String(item.id));
            }
            return nextState;
        } catch (err) {
            console.error('[useLibraryStore] toggleWatchlist failed, rolling back:', err);
            set((state) => {
                const rollbackSet = new Set(state.watchlistIds);
                let rollbackCards = state.watchlistCards;
                if (previousState) {
                    rollbackSet.add(key);
                    if (!rollbackCards.some((c) => c.id === card.id && c.media_type === card.media_type)) {
                        rollbackCards = [card, ...rollbackCards];
                    }
                } else {
                    rollbackSet.delete(key);
                    rollbackCards = state.watchlistCards.filter(
                        (c) => !(c.id === Number(item.id) && c.media_type === item.media_type)
                    );
                }
                return { watchlistIds: rollbackSet, watchlistCards: rollbackCards };
            });
            return previousState;
        }
    },

    toggleFavorite: async (item) => {
        const key = `${item.media_type}:${item.id}`;
        const previousState = get().favoriteIds.has(key);
        const nextState = !previousState;
        const card = toMediaCard(item);

        set((state) => {
            const nextSet = new Set(state.favoriteIds);
            let nextCards = state.favoriteCards;
            if (nextState) {
                nextSet.add(key);
                if (!nextCards.some((c) => c.id === card.id && c.media_type === card.media_type)) {
                    nextCards = [card, ...nextCards];
                }
            } else {
                nextSet.delete(key);
                nextCards = state.favoriteCards.filter(
                    (c) => !(c.id === Number(item.id) && c.media_type === item.media_type)
                );
            }
            return {
                favoriteIds: nextSet,
                favoriteCards: nextCards,
            };
        });

        if (nextState && (!card.title || !card.poster_path)) {
            engineApi
                .getMediaCard(card.media_type, card.id)
                .then((hydrated) => {
                    set((s) => ({
                        favoriteCards: s.favoriteCards.map((c) =>
                            c.id === card.id && c.media_type === card.media_type ? hydrated : c
                        ),
                    }));
                })
                .catch(() => {});
        }

        try {
            if (previousState) {
                await delulu.core.library.removeFromFavorites(item.media_type, String(item.id));
            } else {
                await delulu.core.library.addToFavorites(item.media_type, String(item.id));
            }
            return nextState;
        } catch (err) {
            console.error('[useLibraryStore] toggleFavorite failed, rolling back:', err);
            set((state) => {
                const rollbackSet = new Set(state.favoriteIds);
                let rollbackCards = state.favoriteCards;
                if (previousState) {
                    rollbackSet.add(key);
                    if (!rollbackCards.some((c) => c.id === card.id && c.media_type === card.media_type)) {
                        rollbackCards = [card, ...rollbackCards];
                    }
                } else {
                    rollbackSet.delete(key);
                    rollbackCards = state.favoriteCards.filter(
                        (c) => !(c.id === Number(item.id) && c.media_type === item.media_type)
                    );
                }
                return { favoriteIds: rollbackSet, favoriteCards: rollbackCards };
            });
            return previousState;
        }
    },

    fetchLibraryCards: async (limit, offset, force = false) => {
        const {
            watchlistCards,
            favoriteCards,
            watchedCards,
            watchlistIds,
            favoriteIds,
            watchedIds,
            isInitialized,
            hasFetchedLibrary,
        } = get();

        if (!force && hasFetchedLibrary && (!offset || offset === 0)) {
            return { watchlist: watchlistCards, favorites: favoriteCards, watched: watchedCards };
        }

        if (isInitialized && watchlistIds.size === 0 && favoriteIds.size === 0 && watchedIds.size === 0) {
            set({
                watchlistCards: [],
                favoriteCards: [],
                watchedCards: [],
                hasFetchedLibrary: true,
                isLoadingCards: false,
            });
            return { watchlist: [], favorites: [], watched: [] };
        }

        if (!force && inFlightCardsFetch && (!offset || offset === 0)) {
            return inFlightCardsFetch;
        }

        set({
            isLoadingCards:
                watchlistCards.length === 0 &&
                favoriteCards.length === 0 &&
                watchedCards.length === 0,
        });

        const promise = (async () => {
            try {
                const res = await delulu.core.library.getAllCards(limit, offset);
                set({
                    watchlistCards: res.watchlist || [],
                    favoriteCards: res.favorites || [],
                    watchedCards: res.watched || [],
                    hasFetchedLibrary: true,
                    isLoadingCards: false,
                });
                return res;
            } catch (err) {
                console.error('[useLibraryStore] fetchLibraryCards error:', err);
                set({ isLoadingCards: false });
                return {
                    watchlist: get().watchlistCards,
                    favorites: get().favoriteCards,
                    watched: get().watchedCards,
                };
            } finally {
                inFlightCardsFetch = null;
            }
        })();

        inFlightCardsFetch = promise;
        return promise;
    },

    syncTitleWatched: (mediaType, tmdbId, watched, itemSeed) => {
        const key = `${mediaType}:${tmdbId}`;
        const card = toMediaCard({ id: tmdbId, media_type: mediaType, ...itemSeed });

        set((state) => {
            const nextIds = new Set(state.watchedIds);
            let nextCards = state.watchedCards;
            if (watched) {
                nextIds.add(key);
                if (!nextCards.some((c) => c.id === Number(tmdbId) && c.media_type === mediaType)) {
                    nextCards = [card, ...nextCards];
                }
            } else {
                nextIds.delete(key);
                nextCards = state.watchedCards.filter(
                    (c) => !(c.id === Number(tmdbId) && c.media_type === mediaType)
                );
            }
            return { watchedIds: nextIds, watchedCards: nextCards };
        });

        if (watched && (!card.title || !card.poster_path)) {
            engineApi
                .getMediaCard(mediaType, tmdbId)
                .then((hydrated) => {
                    set((s) => ({
                        watchedCards: s.watchedCards.map((c) =>
                            c.id === Number(tmdbId) && c.media_type === mediaType ? hydrated : c
                        ),
                    }));
                })
                .catch(() => {});
        }
    },
}));
