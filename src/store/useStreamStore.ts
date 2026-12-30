import { create } from 'zustand';
import { delulu, type ProfilePreferences, type StreamItem } from '@delulu/shell';
import {
    findPreferredEarlyMatch,
    getStreamKey,
    parseResolution,
    rankStreams,
    selectBestStream,
    selectNextFallbackStream,
    type RankedStream,
} from '../utils/streamSelector';
import { useSettingsStore } from './useSettingsStore';

const REFRESH_GRACE_MS = 30_000;
const REFRESH_UI_DELAY_MS = 150;
const SSE_BATCH_MS = 50;
const EARLY_PICK_COALESCE_MS = 180;
let refreshGeneration = 0;
let resolutionGeneration = 0;
let refreshUiTimer: ReturnType<typeof setTimeout> | null = null;

function clearRefreshUiTimer() {
    if (refreshUiTimer !== null) {
        clearTimeout(refreshUiTimer);
        refreshUiTimer = null;
    }
}

interface SseStreamAccumulator {
    push: (stream: StreamItem) => void;
    flush: (extraStreams?: StreamItem[]) => { streams: StreamItem[]; ranked: RankedStream[] };
    dispose: () => void;
}

function createSseStreamAccumulator(
    isCurrent: () => boolean,
    getPrefs: () => Partial<ProfilePreferences>,
    getState: () => StreamStoreState,
    setState: (partial: Partial<StreamStoreState>) => void,
    onFlushed?: (ranked: RankedStream[]) => void
): SseStreamAccumulator {
    const seenKeys = new Set<string>();
    const pending: StreamItem[] = [];
    let flushTimer: ReturnType<typeof setTimeout> | null = null;

    const flush = (extraStreams?: StreamItem[]) => {
        if (flushTimer !== null) {
            clearTimeout(flushTimer);
            flushTimer = null;
        }
        if (!isCurrent()) {
            pending.length = 0;
            return { streams: getState().availableStreams, ranked: getState().rankedStreams };
        }
        if (extraStreams) {
            for (const s of extraStreams) {
                const key = getStreamKey(s);
                if (!seenKeys.has(key)) {
                    seenKeys.add(key);
                    pending.push(s);
                }
            }
        }
        if (pending.length === 0) {
            return { streams: getState().availableStreams, ranked: getState().rankedStreams };
        }
        const batch = pending.splice(0, pending.length);
        const updated = [...getState().availableStreams, ...batch];
        const ranked = rankStreams(updated, getPrefs());
        setState({ availableStreams: updated, rankedStreams: ranked });
        onFlushed?.(ranked);
        return { streams: updated, ranked };
    };

    const push = (stream: StreamItem) => {
        if (!isCurrent()) return;
        const key = getStreamKey(stream);
        if (seenKeys.has(key)) return;
        seenKeys.add(key);
        pending.push(stream);
        if (flushTimer === null) {
            flushTimer = setTimeout(() => flush(), SSE_BATCH_MS);
        }
    };

    const dispose = () => {
        if (flushTimer !== null) {
            clearTimeout(flushTimer);
            flushTimer = null;
        }
        pending.length = 0;
    };

    return { push, flush, dispose };
}

export interface StreamStoreState {
    resolvingMediaType: 'movie' | 'tv';
    resolvingTmdbId: string | null;
    resolvingSeason?: number;
    resolvingEpisode?: number;
    lastResolvedAt: number;
    isResolvingStreams: boolean;
    isBackgroundResolving: boolean;
    isRefreshingStreams: boolean;
    showRefreshingUi: boolean;
    refreshError: string | null;
    isSourcePickerOpen: boolean;
    isDrawerOpen: boolean;
    preferDrawer: boolean;
    isAutoFallingBack: boolean;
    fallbackNotification: string | null;
    failedStreamKeys: Set<string>;
    availableStreams: StreamItem[];
    rankedStreams: RankedStream[];
    currentStream: StreamItem | null;
    resolutionError: string | null;

    beginResolution: (params: {
        mediaType: 'movie' | 'tv';
        tmdbId: string;
        seasonNumber?: number;
        episodeNumber?: number;
        autoPlaySource: boolean;
        preferDrawer?: boolean;
        hasInitialStream?: boolean;
    }) => void;
    resolveStreams: (params: {
        mediaType: 'movie' | 'tv';
        id: string | number;
        seasonNumber?: number;
        episodeNumber?: number;
        prefs: Partial<ProfilePreferences>;
        autoPlaySource: boolean;
        preferDrawer?: boolean;
        isStillActive: () => boolean;
    }) => Promise<StreamItem | null>;
    refreshStreamsIfStale: (force?: boolean) => Promise<void>;
    setCurrentStream: (stream: StreamItem | null) => void;
    setTrailerStream: (title: string, url: string) => void;
    setDrawerOpen: (open: boolean) => void;
    closeSourcePicker: () => void;
    openSourcePickerWithError: (error: string) => void;
    setResolutionError: (error: string | null) => void;
    markStreamFailed: (stream: StreamItem) => boolean;
    prepareNextFallback: (
        failedStream: StreamItem,
        prefs: Partial<ProfilePreferences>
    ) => StreamItem | null;
    clearFallbackIndicator: () => void;
    resetStreams: () => void;
}

export const useStreamStore = create<StreamStoreState>((set, get) => ({
    resolvingMediaType: 'movie',
    resolvingTmdbId: null,
    resolvingSeason: undefined,
    resolvingEpisode: undefined,
    lastResolvedAt: 0,
    isResolvingStreams: false,
    isBackgroundResolving: false,
    isRefreshingStreams: false,
    showRefreshingUi: false,
    refreshError: null,
    isSourcePickerOpen: false,
    isDrawerOpen: false,
    preferDrawer: false,
    isAutoFallingBack: false,
    fallbackNotification: null,
    failedStreamKeys: new Set<string>(),
    availableStreams: [],
    rankedStreams: [],
    currentStream: null,
    resolutionError: null,

    beginResolution: ({
        mediaType,
        tmdbId,
        seasonNumber,
        episodeNumber,
        autoPlaySource,
        preferDrawer = false,
        hasInitialStream = false,
    }) => {
        refreshGeneration += 1;
        resolutionGeneration += 1;
        clearRefreshUiTimer();

        if (hasInitialStream) {
            const cur = get();
            const sameTarget =
                cur.resolvingMediaType === mediaType &&
                cur.resolvingTmdbId === tmdbId &&
                cur.resolvingSeason === seasonNumber &&
                cur.resolvingEpisode === episodeNumber &&
                cur.availableStreams.length > 0;
            set({
                resolvingMediaType: mediaType,
                resolvingTmdbId: tmdbId,
                resolvingSeason: seasonNumber,
                resolvingEpisode: episodeNumber,
                lastResolvedAt: sameTarget ? cur.lastResolvedAt : 0,
                isResolvingStreams: false,
                isBackgroundResolving: false,
                isRefreshingStreams: false,
                showRefreshingUi: false,
                refreshError: null,
                isSourcePickerOpen: false,
                isDrawerOpen: false,
                preferDrawer,
                isAutoFallingBack: false,
                fallbackNotification: null,
                failedStreamKeys: sameTarget ? cur.failedStreamKeys : new Set<string>(),
                availableStreams: sameTarget ? cur.availableStreams : [],
                rankedStreams: sameTarget ? cur.rankedStreams : [],
                currentStream: preferDrawer ? cur.currentStream : null,
                resolutionError: null,
            });
            return;
        }

        set({
            resolvingMediaType: mediaType,
            resolvingTmdbId: tmdbId,
            resolvingSeason: seasonNumber,
            resolvingEpisode: episodeNumber,
            lastResolvedAt: 0,
            isResolvingStreams: true,
            isBackgroundResolving: false,
            isRefreshingStreams: false,
            showRefreshingUi: false,
            refreshError: null,
            isSourcePickerOpen: !autoPlaySource && !preferDrawer,
            isDrawerOpen: !autoPlaySource && preferDrawer,
            preferDrawer,
            isAutoFallingBack: false,
            fallbackNotification: null,
            failedStreamKeys: new Set<string>(),
            availableStreams: [],
            rankedStreams: [],
            currentStream: !autoPlaySource && preferDrawer ? get().currentStream : null,
            resolutionError: null,
        });
    },

    resolveStreams: ({
        mediaType,
        id,
        seasonNumber,
        episodeNumber,
        prefs,
        autoPlaySource,
        preferDrawer = false,
        isStillActive,
    }) => {
        const targetId = String(id);
        const myResGen = resolutionGeneration;
        const isCurrent = () => {
            const cur = get();
            return (
                resolutionGeneration === myResGen &&
                cur.resolvingTmdbId === targetId &&
                cur.resolvingSeason === seasonNumber &&
                cur.resolvingEpisode === episodeNumber &&
                isStillActive()
            );
        };

        return new Promise<StreamItem | null>((resolve, reject) => {
            let settled = false;
            let coalesceTimer: ReturnType<typeof setTimeout> | null = null;

            const clearCoalesce = () => {
                if (coalesceTimer !== null) {
                    clearTimeout(coalesceTimer);
                    coalesceTimer = null;
                }
            };

            const settleWith = (result: StreamItem | null) => {
                if (settled) return;
                settled = true;
                clearCoalesce();
                resolve(result);
            };

            const acc = createSseStreamAccumulator(
                isCurrent,
                () => prefs,
                get,
                (partial) => set(partial),
                (ranked) => {
                    if (!autoPlaySource || settled || coalesceTimer !== null) return;
                    if (!findPreferredEarlyMatch(ranked, prefs)) return;

                    // Short burst window so multiple streams from the fast addon settle into top rank.
                    coalesceTimer = setTimeout(() => {
                        coalesceTimer = null;
                        if (settled || !isCurrent()) return;
                        const { ranked: latestRanked } = acc.flush();
                        const earlyBest = findPreferredEarlyMatch(latestRanked, prefs);
                        if (!earlyBest) return;

                        set({
                            isResolvingStreams: false,
                            isBackgroundResolving: true,
                        });
                        settleWith(earlyBest);
                    }, EARLY_PICK_COALESCE_MS);
                }
            );

            delulu.core.playback
                .resolveStreams(mediaType, id, seasonNumber, episodeNumber, acc.push)
                .then((res) => {
                    clearCoalesce();
                    if (!isCurrent()) {
                        acc.dispose();
                        if (!settled) settleWith(null);
                        return;
                    }

                    const { streams: finalStreams, ranked: finalRanked } = acc.flush(res?.streams);
                    set({
                        isResolvingStreams: false,
                        isBackgroundResolving: false,
                        lastResolvedAt: Date.now(),
                    });

                    if (settled) return;

                    if (finalStreams.length === 0) {
                        set({
                            resolutionError: 'No active streams found for this title.',
                            isDrawerOpen: autoPlaySource || preferDrawer,
                            isSourcePickerOpen: !autoPlaySource && !preferDrawer,
                        });
                        settleWith(null);
                        return;
                    }

                    if (autoPlaySource) {
                        const best = selectBestStream(finalStreams, prefs, finalRanked);
                        if (best) {
                            settleWith(best);
                            return;
                        }
                        set({
                            isDrawerOpen: true,
                            resolutionError: 'No sources found in preferred or fallback quality.',
                        });
                        settleWith(null);
                        return;
                    }

                    set(preferDrawer ? { isDrawerOpen: true } : { isSourcePickerOpen: true });
                    settleWith(null);
                })
                .catch((err) => {
                    clearCoalesce();
                    acc.dispose();
                    if (isCurrent()) {
                        set({
                            isResolvingStreams: false,
                            isBackgroundResolving: false,
                        });
                    }
                    if (!settled) {
                        settled = true;
                        reject(err);
                    }
                });
        });
    },

    refreshStreamsIfStale: async (force = false) => {
        const {
            resolvingMediaType,
            resolvingTmdbId,
            resolvingSeason,
            resolvingEpisode,
            isResolvingStreams,
            isBackgroundResolving,
            isRefreshingStreams,
            lastResolvedAt,
        } = get();

        if (!resolvingTmdbId || isResolvingStreams || isBackgroundResolving || isRefreshingStreams) return;
        if (!force && Date.now() - lastResolvedAt < REFRESH_GRACE_MS) return;

        const myGen = ++refreshGeneration;
        clearRefreshUiTimer();
        set({
            isRefreshingStreams: true,
            showRefreshingUi: false,
            refreshError: null,
            availableStreams: [],
            rankedStreams: [],
        });
        // Delay visual dim/spinner past Core's cache-hit window so fast cache hits never flash.
        refreshUiTimer = setTimeout(() => {
            if (refreshGeneration === myGen && get().isRefreshingStreams) {
                set({ showRefreshingUi: true });
            }
        }, REFRESH_UI_DELAY_MS);

        const acc = createSseStreamAccumulator(
            () => refreshGeneration === myGen,
            () => useSettingsStore.getState().preferences || {},
            get,
            (partial) => set(partial)
        );

        try {
            const res = await delulu.core.playback.resolveStreams(
                resolvingMediaType,
                resolvingTmdbId,
                resolvingSeason,
                resolvingEpisode,
                acc.push
            );
            if (refreshGeneration !== myGen) {
                acc.dispose();
                return;
            }

            const fresh = res?.streams;
            if (res?.ok !== false && Array.isArray(fresh)) {
                acc.flush(fresh);
                set({
                    lastResolvedAt: Date.now(),
                    refreshError: null,
                });
            } else {
                acc.dispose();
                set({ refreshError: res?.error || 'Could not refresh streams' });
            }
        } catch (err) {
            acc.dispose();
            if (refreshGeneration === myGen) {
                console.warn('[useStreamStore] Background stream refresh failed:', err);
                set({ refreshError: 'Could not refresh streams' });
            }
        } finally {
            if (refreshGeneration === myGen) {
                clearRefreshUiTimer();
                set({ isRefreshingStreams: false, showRefreshingUi: false });
            }
        }
    },

    setCurrentStream: (stream) => {
        set({
            currentStream: stream,
            isSourcePickerOpen: false,
        });
    },

    setTrailerStream: (title, url) => {
        set({
            currentStream: {
                name: 'Trailer',
                title: `${title} - Trailer`,
                url,
            },
            isSourcePickerOpen: false,
            resolutionError: null,
        });
    },

    setDrawerOpen: (open) => {
        set({ isDrawerOpen: open });
        if (open) {
            void get().refreshStreamsIfStale();
        }
    },

    closeSourcePicker: () => {
        resolutionGeneration += 1;
        set({
            isSourcePickerOpen: false,
            isResolvingStreams: false,
            isBackgroundResolving: false,
            availableStreams: [],
            rankedStreams: [],
            resolutionError: null,
        });
    },

    openSourcePickerWithError: (error) => {
        set({
            resolutionError: error,
            isSourcePickerOpen: true,
        });
    },

    setResolutionError: (error) => set({ resolutionError: error }),

    markStreamFailed: (stream) => {
        const key = getStreamKey(stream);
        if (get().failedStreamKeys.has(key)) return false;

        const next = new Set(get().failedStreamKeys);
        next.add(key);
        set({ failedStreamKeys: next });
        return true;
    },

    prepareNextFallback: (failedStream, prefs) => {
        const nextCandidate = selectNextFallbackStream(
            get().availableStreams,
            get().failedStreamKeys,
            failedStream,
            prefs,
            get().rankedStreams
        );

        if (!nextCandidate) {
            set({
                isAutoFallingBack: false,
                fallbackNotification: null,
                isDrawerOpen: true,
                resolutionError:
                    'Sources in preferred & fallback quality failed. Select a source from the drawer.',
            });
            return null;
        }

        const nextRes = parseResolution(nextCandidate);
        const toastMsg =
            nextRes !== 'unknown'
                ? `Source unavailable, switching to alternative ${nextRes}...`
                : 'Source unavailable, switching to next source...';

        set({
            isAutoFallingBack: true,
            fallbackNotification: toastMsg,
            resolutionError: null,
        });

        setTimeout(() => {
            if (get().fallbackNotification === toastMsg) {
                set({ fallbackNotification: null });
            }
        }, 3000);

        return nextCandidate;
    },

    clearFallbackIndicator: () => {
        set({
            isAutoFallingBack: false,
            fallbackNotification: null,
        });
    },

    resetStreams: () => {
        refreshGeneration += 1;
        resolutionGeneration += 1;
        clearRefreshUiTimer();
        set({
            resolvingMediaType: 'movie',
            resolvingTmdbId: null,
            resolvingSeason: undefined,
            resolvingEpisode: undefined,
            lastResolvedAt: 0,
            isResolvingStreams: false,
            isBackgroundResolving: false,
            isRefreshingStreams: false,
            showRefreshingUi: false,
            refreshError: null,
            isSourcePickerOpen: false,
            isDrawerOpen: false,
            preferDrawer: false,
            isAutoFallingBack: false,
            fallbackNotification: null,
            failedStreamKeys: new Set<string>(),
            availableStreams: [],
            rankedStreams: [],
            currentStream: null,
            resolutionError: null,
        });
    },
}));
