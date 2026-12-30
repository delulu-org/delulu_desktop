import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { usePlayerStore } from '../../store/usePlayerStore';
import { useStreamStore } from '../../store/useStreamStore';
import { StreamItem } from './StreamItem';
import { DrawerDropdown } from './DrawerDropdown';
import { StreamFilterMenu } from './StreamFilterMenu';
import { useStreamFilterState } from './useStreamFilters';
import { PlayerDrawerEpisodes } from './PlayerDrawerEpisodes';
import { getStreamKey } from '../../utils/streamSelector';
import './PlayerDrawer.css';

const INITIAL_BATCH = 20;
const BATCH_STEP = 20;

/** Right-edge drawer: the tab is the handle, the panel slides in behind it. */
export const PlayerDrawer: React.FC = () => {
    const isOpen = useStreamStore((s) => s.isDrawerOpen);
    const setDrawerOpen = useStreamStore((s) => s.setDrawerOpen);
    const isResolvingStreams = useStreamStore((s) => s.isResolvingStreams);
    const isRefreshingStreams = useStreamStore((s) => s.isRefreshingStreams);
    const refreshError = useStreamStore((s) => s.refreshError);
    const resolutionError = useStreamStore((s) => s.resolutionError);
    const refreshStreamsIfStale = useStreamStore((s) => s.refreshStreamsIfStale);
    const resolvingTmdbId = useStreamStore((s) => s.resolvingTmdbId);
    const resolvingSeason = useStreamStore((s) => s.resolvingSeason);
    const resolvingEpisode = useStreamStore((s) => s.resolvingEpisode);
    const rankedStreams = useStreamStore((s) => s.rankedStreams);
    const availableStreams = useStreamStore((s) => s.availableStreams);
    const currentStream = useStreamStore((s) => s.currentStream);
    const failedStreamKeys = useStreamStore((s) => s.failedStreamKeys);
    const openStream = usePlayerStore((s) => s.openStream);
    const playMedia = usePlayerStore((s) => s.playMedia);
    const saveProgress = usePlayerStore((s) => s.saveProgress);
    const tmdbId = usePlayerStore((s) => s.tmdbId);
    const posterPath = usePlayerStore((s) => s.posterPath);
    const mediaTitle = usePlayerStore((s) => s.mediaTitle);
    const mediaType = usePlayerStore((s) => s.mediaType);
    const seasonNumber = usePlayerStore((s) => s.seasonNumber);
    const episodeNumber = usePlayerStore((s) => s.episodeNumber);

    const isLoadingStreams = isResolvingStreams || isRefreshingStreams;

    const {
        addonOptions,
        selectedAddon,
        setSelectedAddon,
        streamFilters,
        setStreamFilters,
        filteredItems,
        resetFilters,
    } = useStreamFilterState(rankedStreams, availableStreams, isLoadingStreams);

    const [drawerView, setDrawerView] = useState<'streams' | 'episodes'>('streams');

    const currentKey = currentStream ? getStreamKey(currentStream) : null;

    const [shouldRenderItems, setShouldRenderItems] = useState(isOpen);
    const [visibleCount, setVisibleCount] = useState(INITIAL_BATCH);
    const bodyRef = useRef<HTMLDivElement | null>(null);
    const sentinelRef = useRef<HTMLDivElement | null>(null);
    const switchingEpisodeRef = useRef(false);

    // Reset filter and view when media/episode changes
    useEffect(() => {
        resetFilters();
        setDrawerView('streams');
    }, [resolvingTmdbId, resolvingSeason, resolvingEpisode, resetFilters]);

    // Reset back to streams view (and playing episode streams if user browsed away) when drawer closes
    useEffect(() => {
        if (isOpen) {
            switchingEpisodeRef.current = false;
            return;
        }
        setDrawerView('streams');
        if (switchingEpisodeRef.current) return;
        if (
            mediaType === 'tv' &&
            seasonNumber !== undefined &&
            episodeNumber !== undefined &&
            (resolvingSeason !== seasonNumber || resolvingEpisode !== episodeNumber)
        ) {
            useStreamStore.setState({
                resolvingSeason: seasonNumber,
                resolvingEpisode: episodeNumber,
                isResolvingStreams: false,
                resolutionError: null,
            });
            void refreshStreamsIfStale(true);
        }
    }, [isOpen, mediaType, seasonNumber, episodeNumber, resolvingSeason, resolvingEpisode, refreshStreamsIfStale]);

    // Mount immediately on open; keep mounted during 300ms close slide, then unmount.
    useEffect(() => {
        if (isOpen) {
            setShouldRenderItems(true);
            return;
        }
        const timer = window.setTimeout(() => {
            setShouldRenderItems(false);
            setVisibleCount(INITIAL_BATCH);
        }, 320);
        return () => window.clearTimeout(timer);
    }, [isOpen]);

    useEffect(() => {
        setVisibleCount(INITIAL_BATCH);
    }, [selectedAddon, streamFilters, resolvingTmdbId, resolvingSeason, resolvingEpisode]);

    useEffect(() => {
        if (!isOpen || !shouldRenderItems) return;
        const root = bodyRef.current;
        const sentinel = sentinelRef.current;
        if (!root || !sentinel || visibleCount >= filteredItems.length) return;

        const observer = new IntersectionObserver(
            (entries) => {
                if (entries[0]?.isIntersecting) {
                    setVisibleCount((prev) => Math.min(prev + BATCH_STEP, filteredItems.length));
                }
            },
            { root, rootMargin: '240px 0px' },
        );
        observer.observe(sentinel);
        return () => observer.disconnect();
    }, [isOpen, shouldRenderItems, visibleCount, filteredItems.length]);

    const handleSelect = useCallback(
        (stream: any) => {
            if (useStreamStore.getState().isRefreshingStreams) return;
            const isDifferentEpisode =
                mediaType === 'tv' &&
                resolvingSeason !== undefined &&
                resolvingEpisode !== undefined &&
                (resolvingSeason !== seasonNumber || resolvingEpisode !== episodeNumber);

            if (isDifferentEpisode) {
                switchingEpisodeRef.current = true;
                saveProgress();
                void playMedia({
                    mediaType: 'tv',
                    id: resolvingTmdbId || tmdbId,
                    title: mediaTitle,
                    posterPath,
                    seasonNumber: resolvingSeason,
                    episodeNumber: resolvingEpisode,
                    initialStream: stream,
                    preferDrawer: true,
                });
            } else {
                openStream(stream, { preserveTime: true });
            }
            setDrawerOpen(false);
        },
        [
            mediaType,
            resolvingSeason,
            resolvingEpisode,
            seasonNumber,
            episodeNumber,
            resolvingTmdbId,
            tmdbId,
            mediaTitle,
            posterPath,
            saveProgress,
            playMedia,
            openStream,
            setDrawerOpen,
        ],
    );

    return (
        <>
            {isOpen && (
                <div
                    className="player-drawer-backdrop"
                    onClick={(e) => {
                        e.stopPropagation();
                        setDrawerOpen(false);
                    }}
                />
            )}
            <div
                className={`player-drawer-panel ${isOpen ? 'is-open' : ''}`}
                onClick={(e) => e.stopPropagation()}
                onWheel={(e) => e.stopPropagation()}
            >
                <div className="player-drawer-head">
                    {mediaType === 'tv' && seasonNumber && episodeNumber ? (
                        <button
                            type="button"
                            className="player-drawer-back-btn"
                            onClick={() =>
                                setDrawerView((prev) => (prev === 'streams' ? 'episodes' : 'streams'))
                            }
                            aria-label={drawerView === 'streams' ? 'Browse episodes' : 'Back to streams'}
                            title={drawerView === 'streams' ? 'Episodes' : 'Back to streams'}
                        >
                            <ChevronLeft size={22} strokeWidth={2.2} />
                        </button>
                    ) : null}
                    <span className="player-drawer-title">
                        {drawerView === 'episodes'
                            ? mediaTitle || 'Episodes'
                            : mediaType === 'tv' && (resolvingSeason ?? seasonNumber) && (resolvingEpisode ?? episodeNumber)
                            ? `S${resolvingSeason ?? seasonNumber} E${resolvingEpisode ?? episodeNumber}`
                            : mediaTitle || 'Sources'}
                    </span>
                </div>

                {shouldRenderItems && mediaType === 'tv' && resolvingTmdbId && seasonNumber && episodeNumber ? (
                    <PlayerDrawerEpisodes
                        tmdbId={resolvingTmdbId}
                        currentSeason={seasonNumber}
                        currentEpisode={episodeNumber}
                        isVisible={drawerView === 'episodes'}
                        onBackToStreams={() => setDrawerView('streams')}
                    />
                ) : null}

                {drawerView === 'streams' && (
                    <>
                        <div className="player-drawer-filter-row">
                            {isLoadingStreams ? (
                                <div className="player-drawer-status-pill" aria-live="polite">
                                    <div className="player-drawer-loader" aria-hidden="true" />
                                    <span>Loading</span>
                                </div>
                            ) : refreshError ? (
                                <div className="player-drawer-status-pill is-error">
                                    <span>Failed</span>
                                    <button
                                        type="button"
                                        className="player-drawer-retry-btn"
                                        onClick={() => void refreshStreamsIfStale(true)}
                                    >
                                        Retry
                                    </button>
                                </div>
                            ) : null}

                            <DrawerDropdown
                                options={addonOptions}
                                value={selectedAddon}
                                onChange={setSelectedAddon}
                                ariaLabel="Filter streams by addon"
                            />
                            <StreamFilterMenu
                                value={streamFilters}
                                onChange={setStreamFilters}
                            />
                        </div>

                        <div
                            ref={bodyRef}
                            className="player-drawer-body"
                            aria-busy={isLoadingStreams}
                        >
                            {!shouldRenderItems ? null : filteredItems.length === 0 ? (
                                isLoadingStreams ? (
                                    <div className="player-drawer-empty">
                                        <div className="player-drawer-loader player-drawer-loader-lg" aria-hidden="true" />
                                        <span>Querying addons...</span>
                                    </div>
                                ) : (
                                    <div className="player-drawer-empty">
                                        {refreshError || resolutionError || 'No streams available'}
                                    </div>
                                )
                            ) : (
                                <>
                                    {filteredItems.slice(0, visibleCount).map((item, idx) => {
                                        const key = getStreamKey(item.stream) || String(idx);
                                        const isSelected = Boolean(currentKey && key === currentKey);
                                        const isFailed = failedStreamKeys.has(key);
                                        return (
                                            <StreamItem
                                                key={`${key}-${idx}`}
                                                stream={item.stream}
                                                ranked={item.ranked}
                                                isSelected={isSelected}
                                                isFailed={isFailed}
                                                onSelect={handleSelect}
                                            />
                                        );
                                    })}
                                    {visibleCount < filteredItems.length && (
                                        <div ref={sentinelRef} style={{ height: 1, flexShrink: 0 }} aria-hidden="true" />
                                    )}
                                </>
                            )}
                        </div>
                    </>
                )}
            </div>
            <button
                type="button"
                className={`player-drawer-tab ${isOpen ? 'is-open' : ''}`}
                aria-label={isOpen ? 'Close drawer' : 'Open drawer'}
                aria-expanded={isOpen}
                onClick={(e) => {
                    e.stopPropagation();
                    setDrawerOpen(!isOpen);
                }}
            >
                <ChevronLeft size={30} />
            </button>
        </>
    );
};
