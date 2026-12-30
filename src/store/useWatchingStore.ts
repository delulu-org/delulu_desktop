import { create } from 'zustand';
import {
    delulu,
    engineApi,
    type ContinueWatchingRecord,
    type ContinueWatchingPayload,
    type DetailsPayload,
    type MediaCard,
    type MetaStatus,
    type WatchedHistoryItem,
    type WatchedItemKey,
    type WatchedMetaHierarchy,
} from '@delulu/shell';
import {
    isAirDateReleased,
    mergeContinueWatchingWithHistory,
    resolveNextAiredEpisode,
} from '../utils/continueWatching';
import { useLibraryStore } from './useLibraryStore';
import { usePlayerMetaStore } from './usePlayerMetaStore';

export interface ContinueWatchingItem {
    id: number;
    media_type: 'movie' | 'tv';
    title: string;
    poster_path: string | null;
    release_year?: string | null;
    season_number?: number;
    episode_number?: number;
    progress_percentage: number;
    current_time_sec: number;
    duration_sec: number;
    updated_at?: number;
    isNextUp?: boolean;
}

export interface WatchingStore {
    // ── Continue Watching (Resume + Up Next) ─────────────────────────────────
    items: ContinueWatchingItem[];
    isLoading: boolean;
    hasFetched: boolean;

    // ── Per-Title 3-Level Watched Hierarchy Cache ────────────────────────────
    watchedMeta: Map<string, MetaStatus>;

    // ── Continue Watching Actions ────────────────────────────────────────────
    fetchContinueWatching: (force?: boolean) => Promise<void>;
    recordProgress: (payload: {
        tmdb_id: number;
        media_type: 'movie' | 'tv' | string;
        title?: string;
        poster_path?: string | null;
        release_year?: string | null;
        season_number?: number | null;
        episode_number?: number | null;
        current_time_sec: number;
        duration_sec: number;
        progress_percentage?: number | null;
    }) => Promise<void>;
    removeItem: (
        mediaType: 'movie' | 'tv' | string,
        tmdbId: number | string,
        season?: number,
        episode?: number
    ) => Promise<void>;

    // ── Watched Meta Actions (Deduped & Cached) ──────────────────────────────
    fetchMetaStatus: (mediaType: string, tmdbId: number, force?: boolean) => Promise<MetaStatus | null>;
    mutateWatched: (
        mediaType: 'movie' | 'tv' | string,
        tmdbId: number,
        action: 'mark' | 'unmark',
        items: WatchedItemKey[],
        itemSeed?: Partial<MediaCard>
    ) => Promise<boolean>;
    toggleTitleWatched: (
        item: (MediaCard | DetailsPayload) & { media_type: 'movie' | 'tv' | string; id: number | string }
    ) => Promise<boolean>;

    clear: () => void;
}

// Module-level deduplication maps to prevent concurrent duplicate network calls
let inFlightCwFetch: Promise<void> | null = null;
const inFlightMetaFetches = new Map<string, Promise<MetaStatus | null>>();

function getFurthestWatchedEpisode(
    watchedHierarchy?: WatchedMetaHierarchy
): { season: number; episode: number } | null {
    if (!watchedHierarchy?.episodes) return null;
    let best: { season: number; episode: number } | null = null;

    for (const [sStr, epList] of Object.entries(watchedHierarchy.episodes)) {
        const sNum = Number(sStr);
        if (!Number.isFinite(sNum) || sNum <= 0 || !Array.isArray(epList) || epList.length === 0) {
            continue;
        }
        const maxEp = Math.max(...epList);
        if (
            maxEp > 0 &&
            (!best || sNum > best.season || (sNum === best.season && maxEp > best.episode))
        ) {
            best = { season: sNum, episode: maxEp };
        }
    }
    return best;
}

export const useWatchingStore = create<WatchingStore>((set, get) => ({
    items: [],
    isLoading: false,
    hasFetched: false,
    watchedMeta: new Map<string, MetaStatus>(),

    fetchContinueWatching: async (force = false) => {
        const { hasFetched, isLoading, items } = get();
        if (!force && hasFetched) return;
        if (isLoading && inFlightCwFetch) return inFlightCwFetch;

        if (items.length === 0) {
            set({ isLoading: true });
        }

        const run = (async () => {
            try {
                const [records, historyRes] = await Promise.all([
                    delulu.core.playback.getContinueWatching(),
                    delulu.core.library
                        .getWatchedHistory()
                        .catch(() => ({ ok: false, items: [] as WatchedHistoryItem[] })),
                ]);

                const cwRecords: ContinueWatchingRecord[] = Array.isArray(records) ? records : [];
                const historyItems: WatchedHistoryItem[] = Array.isArray(historyRes?.items)
                    ? historyRes.items
                    : [];
                const candidates = mergeContinueWatchingWithHistory(cwRecords, historyItems);

                if (candidates.length === 0) {
                    set({ items: [], hasFetched: true, isLoading: false });
                    return;
                }

                const currentMap = new Map(get().items.map((i) => [`${i.media_type}:${i.id}`, i]));

                const cards = await Promise.all(
                    candidates.map(async (cand): Promise<ContinueWatchingItem | null> => {
                        let targetSeason = cand.season_number;
                        let targetEpisode = cand.episode_number;
                        const isNextUp = cand.kind === 'up_next';

                        if (isNextUp) {
                            if (!targetSeason || !targetEpisode) return null;
                            const nextEp = await resolveNextAiredEpisode(
                                cand.tmdb_id,
                                targetSeason,
                                targetEpisode,
                                engineApi.getTvSeasonEpisodes,
                                engineApi.getDetailsFeed
                            );
                            if (!nextEp) return null;
                            targetSeason = nextEp.season;
                            targetEpisode = nextEp.episode;
                        }

                        const key = `${cand.media_type}:${cand.tmdb_id}`;
                        const cached = currentMap.get(key);

                        if (cached && cached.poster_path && cached.title) {
                            return {
                                ...cached,
                                progress_percentage: cand.progress_percentage,
                                current_time_sec: cand.current_time_sec,
                                duration_sec: cand.duration_sec,
                                season_number: targetSeason,
                                episode_number: targetEpisode,
                                updated_at: cand.updated_at,
                                isNextUp,
                            };
                        }

                        try {
                            const card = await engineApi.getMediaCard(cand.media_type, cand.tmdb_id);
                            return {
                                id: cand.tmdb_id,
                                media_type: cand.media_type,
                                title: card?.title || `Item ${cand.tmdb_id}`,
                                poster_path: card?.poster_path || null,
                                release_year: card?.release_year || null,
                                progress_percentage: cand.progress_percentage,
                                current_time_sec: cand.current_time_sec,
                                duration_sec: cand.duration_sec,
                                season_number: targetSeason,
                                episode_number: targetEpisode,
                                updated_at: cand.updated_at,
                                isNextUp,
                            };
                        } catch {
                            return null;
                        }
                    })
                );

                const validCards = cards.filter((c): c is ContinueWatchingItem => c !== null);
                set({
                    items: validCards,
                    hasFetched: true,
                    isLoading: false,
                });

                // Pre-warm player metadata for all Continue Watching items with bounded
                // concurrency so resuming from cold start doesn't wait on upstream fetches.
                const { fetchPlayerMeta } = usePlayerMetaStore.getState();
                let nextIdx = 0;
                const workerCount = Math.min(4, validCards.length);
                for (let w = 0; w < workerCount; w++) {
                    void (async () => {
                        while (nextIdx < validCards.length) {
                            const item = validCards[nextIdx++];
                            await fetchPlayerMeta(
                                item.media_type,
                                item.id,
                                item.media_type === 'tv' ? item.season_number : undefined,
                                item.media_type === 'tv' ? item.episode_number : undefined,
                            ).catch(() => {});
                        }
                    })();
                }
            } catch (err) {
                console.warn('[useWatchingStore] Failed to fetch continue watching:', err);
                set({ hasFetched: true, isLoading: false });
            } finally {
                inFlightCwFetch = null;
            }
        })();

        inFlightCwFetch = run;
        return run;
    },

    recordProgress: async (payload) => {
        if (!payload.tmdb_id || isNaN(payload.tmdb_id) || payload.tmdb_id <= 0) return;
        // Guard against short placeholder/error clips (< 120s, matching Delulu MinRealContentDurationMs)
        if (payload.duration_sec > 0 && payload.duration_sec < 120) return;

        const duration = payload.duration_sec > 0 ? payload.duration_sec : 1;
        const progress =
            payload.progress_percentage ??
            Math.min(Math.max((payload.current_time_sec / duration) * 100, 0), 100);

        const isCompleted = progress >= 90;
        const sNum = payload.season_number && payload.season_number > 0 ? payload.season_number : undefined;
        const eNum = payload.episode_number && payload.episode_number > 0 ? payload.episode_number : undefined;
        const key = `${payload.media_type}:${payload.tmdb_id}`;

        const existingItem = get().items.find(
            (i) => i.id === payload.tmdb_id && i.media_type === payload.media_type
        );

        // Avoid flickering & redundant re-resolution on repeated 90%-100% credit ticks
        if (
            isCompleted &&
            existingItem?.isNextUp &&
            payload.media_type === 'tv' &&
            sNum &&
            eNum &&
            existingItem.season_number &&
            existingItem.episode_number &&
            (existingItem.season_number > sNum ||
                (existingItem.season_number === sNum && existingItem.episode_number > eNum))
        ) {
            return;
        }

        // 1. Atomic 0ms optimistic update for both Continue Watching & watchedMeta
        set((state) => {
            const nextItems = isCompleted
                ? state.items.filter(
                      (i) => !(i.id === payload.tmdb_id && i.media_type === payload.media_type)
                  )
                : [
                      {
                          id: payload.tmdb_id,
                          media_type: payload.media_type as 'movie' | 'tv',
                          title: payload.title || existingItem?.title || `Item ${payload.tmdb_id}`,
                          poster_path:
                              payload.poster_path !== undefined
                                  ? payload.poster_path
                                  : existingItem?.poster_path ?? null,
                          release_year: payload.release_year || existingItem?.release_year || null,
                          season_number: sNum,
                          episode_number: eNum,
                          progress_percentage: progress,
                          current_time_sec: payload.current_time_sec,
                          duration_sec: payload.duration_sec,
                          updated_at: Math.floor(Date.now() / 1000),
                          isNextUp: false,
                      } satisfies ContinueWatchingItem,
                      ...state.items.filter(
                          (i) => !(i.id === payload.tmdb_id && i.media_type === payload.media_type)
                      ),
                  ];

            if (!isCompleted) {
                return { items: nextItems };
            }

            const existingMeta = state.watchedMeta.get(key);
            const libState = useLibraryStore.getState();
            const baseMeta: MetaStatus = existingMeta || {
                media_type: payload.media_type as 'movie' | 'tv',
                tmdb_id: payload.tmdb_id,
                in_watchlist: libState.watchlistIds.has(key),
                is_favorite: libState.favoriteIds.has(key),
                watched: {
                    title_watched: false,
                    seasons: [],
                    episodes: {},
                },
            };

            const nextWatched: WatchedMetaHierarchy = {
                title_watched:
                    payload.media_type === 'movie'
                        ? true
                        : baseMeta.watched?.title_watched ?? false,
                seasons: [...(baseMeta.watched?.seasons || [])],
                episodes: { ...(baseMeta.watched?.episodes || {}) },
            };

            if (payload.media_type === 'tv' && sNum && eNum) {
                const sKey = String(sNum);
                const epList = [...(nextWatched.episodes[sKey] || [])];
                if (!epList.includes(eNum)) {
                    epList.push(eNum);
                    nextWatched.episodes[sKey] = epList;
                }
            }

            const nextMap = new Map(state.watchedMeta);
            nextMap.set(key, { ...baseMeta, watched: nextWatched });

            return { items: nextItems, watchedMeta: nextMap };
        });

        // Notify Library collections one-way if a movie finished
        if (isCompleted && payload.media_type === 'movie') {
            useLibraryStore.getState().syncTitleWatched('movie', payload.tmdb_id, true, {
                id: payload.tmdb_id,
                media_type: 'movie',
                title: payload.title || existingItem?.title || '',
                poster_path: payload.poster_path ?? existingItem?.poster_path ?? null,
                release_year: payload.release_year || existingItem?.release_year || null,
            });
        }

        // 2. Background backend sync + Up Next resolution on completion
        try {
            const apiPayload: ContinueWatchingPayload = {
                tmdb_id: payload.tmdb_id,
                media_type: payload.media_type,
                season_number: sNum ?? null,
                episode_number: eNum ?? null,
                current_time_sec: payload.current_time_sec,
                duration_sec: payload.duration_sec,
                progress_percentage: progress,
            };
            await delulu.core.playback.saveContinueWatching(apiPayload);

            if (isCompleted && payload.media_type === 'tv' && sNum && eNum) {
                const nextEp = await resolveNextAiredEpisode(
                    payload.tmdb_id,
                    sNum,
                    eNum,
                    engineApi.getTvSeasonEpisodes,
                    engineApi.getDetailsFeed
                );
                if (nextEp) {
                    const cardMeta =
                        existingItem && existingItem.poster_path && existingItem.title
                            ? existingItem
                            : await engineApi.getMediaCard('tv', payload.tmdb_id).catch(() => null);
                    const upNextItem: ContinueWatchingItem = {
                        id: payload.tmdb_id,
                        media_type: 'tv',
                        title: payload.title || cardMeta?.title || `Item ${payload.tmdb_id}`,
                        poster_path: payload.poster_path ?? cardMeta?.poster_path ?? null,
                        release_year: payload.release_year || cardMeta?.release_year || null,
                        season_number: nextEp.season,
                        episode_number: nextEp.episode,
                        progress_percentage: 0,
                        current_time_sec: 0,
                        duration_sec: 0,
                        updated_at: Math.floor(Date.now() / 1000),
                        isNextUp: true,
                    };
                    set((state) => ({
                        items: [
                            upNextItem,
                            ...state.items.filter(
                                (i) => !(i.id === payload.tmdb_id && i.media_type === 'tv')
                            ),
                        ],
                    }));
                }
            }
        } catch (err) {
            console.warn('[useWatchingStore] Backend sync failed:', err);
        }
    },

    removeItem: async (mediaType, tmdbId, season, episode) => {
        const idNum = Number(tmdbId);
        const previousItems = get().items;
        const targetItem = previousItems.find(
            (i) => i.id === idNum && i.media_type === mediaType
        );

        set((state) => ({
            items: state.items.filter(
                (i) => !(i.id === idNum && i.media_type === mediaType)
            ),
        }));

        try {
            if (targetItem?.isNextUp) {
                await delulu.core.library.dismissUpNext(mediaType, idNum);
            } else {
                await delulu.core.playback.deleteContinueWatching(mediaType, idNum, season, episode);
            }
        } catch (err) {
            console.warn('[useWatchingStore] Delete failed, rolling back:', err);
            set({ items: previousItems });
        }
    },

    fetchMetaStatus: async (mediaType, tmdbId, force = false) => {
        const key = `${mediaType}:${tmdbId}`;

        // 1. In-memory cache hit (prevents double-fetching when HeroInfo & EpisodeSection both mount)
        if (!force && get().watchedMeta.has(key)) {
            return get().watchedMeta.get(key) ?? null;
        }

        // 2. Deduplicate concurrent in-flight requests for the same title
        const existingPromise = inFlightMetaFetches.get(key);
        if (existingPromise) {
            return existingPromise;
        }

        const promise = (async () => {
            try {
                const meta = await delulu.core.library.getMetaStatus(mediaType, tmdbId);
                set((state) => {
                    const nextMap = new Map(state.watchedMeta);
                    nextMap.set(key, meta);
                    return { watchedMeta: nextMap };
                });
                return meta;
            } catch (err) {
                console.error(`[useWatchingStore] fetchMetaStatus error for ${key}:`, err);
                return null;
            } finally {
                inFlightMetaFetches.delete(key);
            }
        })();

        inFlightMetaFetches.set(key, promise);
        return promise;
    },

    mutateWatched: async (mediaType, tmdbId, action, items, itemSeed) => {
        if (items.length === 0) return false;
        const key = `${mediaType}:${tmdbId}`;
        const prevMeta = get().watchedMeta.get(key);
        const prevItems = get().items;

        const hasTitleMutation = items.some(
            (it) => (it.season ?? -1) === -1 && (it.episode ?? -1) === -1
        );

        const libState = useLibraryStore.getState();
        const baseMeta: MetaStatus = prevMeta || {
            media_type: mediaType as 'movie' | 'tv',
            tmdb_id: tmdbId,
            in_watchlist: libState.watchlistIds.has(key),
            is_favorite: libState.favoriteIds.has(key),
            watched: {
                title_watched: false,
                seasons: [],
                episodes: {},
            },
        };
        const nextWatched: WatchedMetaHierarchy = {
            title_watched: baseMeta.watched?.title_watched ?? false,
            seasons: [...(baseMeta.watched?.seasons || [])],
            episodes: { ...(baseMeta.watched?.episodes || {}) },
        };

        for (const it of items) {
            const s = it.season ?? -1;
            const e = it.episode ?? -1;

            if (s === -1 && e === -1) {
                nextWatched.title_watched = action === 'mark';
            } else if (s > 0 && e === -1) {
                if (action === 'mark') {
                    if (!nextWatched.seasons.includes(s)) nextWatched.seasons.push(s);
                } else {
                    nextWatched.seasons = nextWatched.seasons.filter((sn) => sn !== s);
                }
            } else if (s > 0 && e > 0) {
                const sKey = String(s);
                const epList = [...(nextWatched.episodes[sKey] || [])];
                if (action === 'mark') {
                    if (!epList.includes(e)) epList.push(e);
                } else {
                    const idx = epList.indexOf(e);
                    if (idx !== -1) epList.splice(idx, 1);
                }
                nextWatched.episodes[sKey] = epList;
            }
        }

        // Optimistically update watchedMeta + evict Continue Watching on title mark
        const shouldRemoveCwOptimistically =
            nextWatched.title_watched || (mediaType === 'movie' && action === 'mark');

        set((state) => {
            const nextMap = new Map(state.watchedMeta);
            nextMap.set(key, { ...baseMeta, watched: nextWatched });
            return {
                watchedMeta: nextMap,
                items: shouldRemoveCwOptimistically
                    ? state.items.filter((i) => !(i.id === tmdbId && i.media_type === mediaType))
                    : state.items,
            };
        });

        // One-way sync to Library Collections if title-level changed
        if (hasTitleMutation) {
            useLibraryStore.getState().syncTitleWatched(mediaType, tmdbId, action === 'mark', itemSeed);
        }

        // Helper to reconcile Continue Watching / Up Next against authoritative watched hierarchy
        const syncContinueWatchingCard = async (hierarchy: WatchedMetaHierarchy) => {
            if (hierarchy.title_watched || (mediaType === 'movie' && action === 'mark')) {
                set((state) => ({
                    items: state.items.filter((i) => !(i.id === tmdbId && i.media_type === mediaType)),
                }));
                return;
            }
            if (mediaType !== 'tv') return;

            const existing = get().items.find(
                (i) => i.id === tmdbId && i.media_type === 'tv'
            );
            const targetSeed = getFurthestWatchedEpisode(hierarchy);

            if (!targetSeed) {
                if (existing?.isNextUp) {
                    set((state) => ({
                        items: state.items.filter((i) => !(i.id === tmdbId && i.media_type === 'tv')),
                    }));
                }
                return;
            }

            const markedExistingResume =
                action === 'mark' &&
                existing &&
                !existing.isNextUp &&
                items.some(
                    (it) =>
                        it.season === existing.season_number &&
                        it.episode === existing.episode_number
                );
            if (existing && !existing.isNextUp && !markedExistingResume) {
                return;
            }

            const nextEp = await resolveNextAiredEpisode(
                tmdbId,
                targetSeed.season,
                targetSeed.episode,
                engineApi.getTvSeasonEpisodes,
                engineApi.getDetailsFeed
            );
            if (!nextEp) {
                if (existing) {
                    set((state) => ({
                        items: state.items.filter((i) => !(i.id === tmdbId && i.media_type === 'tv')),
                    }));
                }
                return;
            }

            const cardMeta =
                existing && existing.poster_path && existing.title
                    ? existing
                    : await engineApi.getMediaCard('tv', tmdbId).catch(() => null);

            const upNextItem: ContinueWatchingItem = {
                id: tmdbId,
                media_type: 'tv',
                title: existing?.title || cardMeta?.title || `Item ${tmdbId}`,
                poster_path: existing?.poster_path ?? cardMeta?.poster_path ?? null,
                release_year: existing?.release_year || cardMeta?.release_year || null,
                season_number: nextEp.season,
                episode_number: nextEp.episode,
                progress_percentage: 0,
                current_time_sec: 0,
                duration_sec: 0,
                updated_at: Math.floor(Date.now() / 1000),
                isNextUp: true,
            };

            set((state) => ({
                items: [
                    upNextItem,
                    ...state.items.filter((i) => !(i.id === tmdbId && i.media_type === 'tv')),
                ],
            }));
        };

        void syncContinueWatchingCard(nextWatched);

        try {
            let lastRes: { ok: boolean } | null = null;
            for (let i = 0; i < items.length; i += 500) {
                lastRes = await delulu.core.library.mutateWatched({
                    media_type: mediaType as 'movie' | 'tv',
                    tmdb_id: tmdbId,
                    action,
                    items: items.slice(i, i + 500),
                });
            }
            if (lastRes && lastRes.ok) {
                // Evict stale continue_watching DB rows when an in-progress movie/episode is marked watched
                if (action === 'mark') {
                    const prevCw = prevItems.find(
                        (i) => i.id === tmdbId && i.media_type === mediaType && !i.isNextUp
                    );
                    if (
                        prevCw &&
                        (mediaType === 'movie' ||
                            hasTitleMutation ||
                            items.some(
                                (it) =>
                                    it.season === prevCw.season_number &&
                                    it.episode === prevCw.episode_number
                            ))
                    ) {
                        void delulu.core.playback
                            .deleteContinueWatching(
                                mediaType,
                                tmdbId,
                                prevCw.season_number,
                                prevCw.episode_number
                            )
                            .catch(() => {});
                    }
                }
                // Server validation: force refresh authoritative meta_status
                const updatedMeta = await get().fetchMetaStatus(mediaType, tmdbId, true);
                if (updatedMeta) {
                    if (hasTitleMutation) {
                        useLibraryStore
                            .getState()
                            .syncTitleWatched(
                                mediaType,
                                tmdbId,
                                !!updatedMeta.watched?.title_watched,
                                itemSeed
                            );
                    }
                    await syncContinueWatchingCard(updatedMeta.watched);
                }
                return true;
            }

            // Rollback on server rejection
            set((state) => {
                const nextMap = new Map(state.watchedMeta);
                if (prevMeta) nextMap.set(key, prevMeta);
                else nextMap.delete(key);
                return { watchedMeta: nextMap, items: prevItems };
            });
            if (hasTitleMutation) {
                useLibraryStore.getState().syncTitleWatched(mediaType, tmdbId, !!prevMeta?.watched?.title_watched);
            }
            return false;
        } catch (err) {
            console.error(`[useWatchingStore] mutateWatched error for ${key}:`, err);
            set((state) => {
                const nextMap = new Map(state.watchedMeta);
                if (prevMeta) nextMap.set(key, prevMeta);
                else nextMap.delete(key);
                return { watchedMeta: nextMap, items: prevItems };
            });
            if (hasTitleMutation) {
                useLibraryStore.getState().syncTitleWatched(mediaType, tmdbId, !!prevMeta?.watched?.title_watched);
            }
            return false;
        }
    },

    toggleTitleWatched: async (item) => {
        const tmdbId = Number(item.id);
        const mediaType = item.media_type;
        const key = `${mediaType}:${tmdbId}`;

        const currentlyWatched =
            get().watchedMeta.get(key)?.watched?.title_watched ??
            useLibraryStore.getState().watchedIds.has(key);
        const nextWatched = !currentlyWatched;
        const action: 'mark' | 'unmark' = nextWatched ? 'mark' : 'unmark';

        const mutationItems: WatchedItemKey[] = [{ season: -1, episode: -1 }];

        if (mediaType === 'tv') {
            // Instant 0ms UI feedback on the Eye button while seasons/episodes resolve
            useLibraryStore.getState().syncTitleWatched('tv', tmdbId, nextWatched, {
                id: tmdbId,
                media_type: 'tv',
                title: item.title,
                poster_path: item.poster_path,
                release_year: item.release_year,
            });

            if (nextWatched) {
                // Optimistically remove CW / add watched card before fetching season lists for long series
                const seasons =
                    'seasons' in item && Array.isArray(item.seasons)
                        ? item.seasons
                        : (await engineApi.getDetailsFeed('tv', tmdbId).catch(() => null))?.seasons || [];
                const mainSeasons = seasons.filter((s) => s.season_number > 0);
                for (const s of mainSeasons) {
                    mutationItems.push({ season: s.season_number, episode: -1 });
                }
                const seasonEpisodes = await Promise.all(
                    mainSeasons.map((s) =>
                        s.episodes && s.episodes.length > 0
                            ? Promise.resolve(s.episodes)
                            : engineApi.getTvSeasonEpisodes(tmdbId, s.season_number).catch(() => [])
                    )
                );
                for (const eps of seasonEpisodes) {
                    for (const ep of eps) {
                        if (ep.episode_number > 0 && isAirDateReleased(ep.air_date)) {
                            mutationItems.push({ season: ep.season_number, episode: ep.episode_number });
                        }
                    }
                }
            } else {
                const meta =
                    get().watchedMeta.get(key) ?? (await get().fetchMetaStatus('tv', tmdbId));
                for (const sn of meta?.watched?.seasons || []) {
                    if (sn > 0) mutationItems.push({ season: sn, episode: -1 });
                }
                const epMap = meta?.watched?.episodes || {};
                for (const [seasonStr, epList] of Object.entries(epMap)) {
                    const sNum = parseInt(seasonStr, 10);
                    for (const epNum of epList) {
                        mutationItems.push({ season: sNum, episode: epNum });
                    }
                }
            }
        }

        await get().mutateWatched(mediaType, tmdbId, action, mutationItems, {
            id: tmdbId,
            media_type: mediaType as 'movie' | 'tv',
            title: item.title,
            poster_path: item.poster_path,
            release_year: item.release_year,
        });
        return nextWatched;
    },

    clear: () => {
        inFlightCwFetch = null;
        inFlightMetaFetches.clear();
        set({
            items: [],
            isLoading: false,
            hasFetched: false,
            watchedMeta: new Map<string, MetaStatus>(),
        });
    },
}));
