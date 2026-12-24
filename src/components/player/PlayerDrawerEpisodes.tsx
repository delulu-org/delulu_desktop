import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Play } from 'lucide-react';
import { type EpisodeItem, type SeasonItem } from '@delulu/shell';
import { usePlayerMetaStore } from '../../store/usePlayerMetaStore';
import { usePlayerStore } from '../../store/usePlayerStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { useStreamStore } from '../../store/useStreamStore';
import { isEpisodeAired } from '../../pages/movie_tv_detail/common/episodes/EpisodeCard';
import {
    seasonsCache,
    seasonEpisodesCache,
    seedEpisodeCachesFromMeta,
    getOrFetchSeasons,
    getOrFetchSeasonEpisodes,
} from '../../utils/episodeCache';
import { DrawerDropdown, type DrawerDropdownOption } from './DrawerDropdown';
import './PlayerDrawerEpisodes.css';

interface PlayerDrawerEpisodesProps {
    tmdbId: string;
    currentSeason: number;
    currentEpisode: number;
    isVisible: boolean;
    onBackToStreams: () => void;
}

const formatRuntime = (minutes: number | null): string | null => {
    if (!minutes || minutes <= 0) return null;
    if (minutes < 60) return `${minutes}m`;
    const hrs = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
};

const formatAirDate = (airDate: string): string => {
    try {
        const parsed = new Date(airDate);
        if (isNaN(parsed.getTime())) return airDate;
        return parsed.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
        });
    } catch {
        return airDate;
    }
};

export const PlayerDrawerEpisodes: React.FC<PlayerDrawerEpisodesProps> = ({
    tmdbId,
    currentSeason,
    currentEpisode,
    isVisible,
    onBackToStreams,
}) => {
    const numId = Number(tmdbId);
    const metaKey = `tv:${numId}:s${currentSeason}e${currentEpisode}`;
    const playerMeta = usePlayerMetaStore((s) => s.items[metaKey]);
    const mediaTitle = usePlayerStore((s) => s.mediaTitle);
    const posterPath = usePlayerStore((s) => s.posterPath);
    const setDrawerOpen = useStreamStore((s) => s.setDrawerOpen);

    const [seasons, setSeasons] = useState<SeasonItem[]>(
        () => playerMeta?.seasons ?? seasonsCache.get(numId) ?? [],
    );
    const [selectedSeason, setSelectedSeason] = useState<number>(currentSeason);
    const [displayedSeason, setDisplayedSeason] = useState<number>(currentSeason);
    const [isLoadingSeason, setIsLoadingSeason] = useState<boolean>(false);
    const [, setCacheTick] = useState(0);

    const listRef = useRef<HTMLDivElement | null>(null);
    const activeCardRef = useRef<HTMLButtonElement | null>(null);
    const wasVisibleRef = useRef<boolean>(false);

    // Seed caches from playerMeta whenever it hydrates
    useEffect(() => {
        if (isNaN(numId) || numId <= 0) return;
        seedEpisodeCachesFromMeta(numId, currentSeason, playerMeta);
        if (playerMeta?.seasons?.length) {
            setSeasons((prev) => (prev.length > 0 ? prev : playerMeta.seasons!));
        }
        if (playerMeta?.episodes?.length) {
            setCacheTick((t) => t + 1);
        }
    }, [numId, currentSeason, playerMeta]);

    // Reset selected season when the playing episode's show/season changes
    useEffect(() => {
        setSelectedSeason(currentSeason);
        setDisplayedSeason(currentSeason);
    }, [numId, currentSeason]);

    // Fallback: fetch show seasons once if not already hydrated
    useEffect(() => {
        if (seasons.length > 0 || isNaN(numId) || numId <= 0) return;
        const cached = seasonsCache.get(numId);
        if (cached?.length) {
            setSeasons(cached);
            return;
        }
        let cancelled = false;
        getOrFetchSeasons(numId)
            .then((fetched) => {
                if (!cancelled && fetched.length > 0) {
                    setSeasons(fetched);
                }
            })
            .catch((err) => console.warn('[PlayerDrawerEpisodes] Failed fetching seasons:', err));
        return () => {
            cancelled = true;
        };
    }, [numId, seasons.length]);

    // Fetch season episodes on switch while keeping previous season rendered until ready (no layout collapse)
    useEffect(() => {
        if (isNaN(numId) || numId <= 0) return;
        const epKey = `${numId}:${selectedSeason}`;
        if (seasonEpisodesCache.has(epKey)) {
            setDisplayedSeason(selectedSeason);
            setIsLoadingSeason(false);
            return;
        }

        let cancelled = false;
        setIsLoadingSeason(true);
        getOrFetchSeasonEpisodes(numId, selectedSeason)
            .then(() => {
                if (!cancelled) {
                    setDisplayedSeason(selectedSeason);
                    setCacheTick((t) => t + 1);
                }
            })
            .catch((err) => console.warn('[PlayerDrawerEpisodes] Failed fetching episodes:', err))
            .finally(() => {
                if (!cancelled) setIsLoadingSeason(false);
            });
        return () => {
            cancelled = true;
        };
    }, [numId, selectedSeason]);

    const seasonOptions = useMemo<DrawerDropdownOption<number>[]>(() => {
        const list = seasons
            .filter((s) => s.episode_count > 0 || s.season_number === currentSeason)
            .sort((a, b) => {
                if (a.season_number === 0) return 1;
                if (b.season_number === 0) return -1;
                return a.season_number - b.season_number;
            });

        if (list.length === 0) {
            return [{ value: currentSeason, label: `Season ${currentSeason}` }];
        }

        return list.map((s) => ({
            value: s.season_number,
            label: s.name?.trim() || (s.season_number === 0 ? 'Specials' : `Season ${s.season_number}`),
        }));
    }, [seasons, currentSeason]);

    const episodes = seasonEpisodesCache.get(`${numId}:${displayedSeason}`) ?? [];

    // Scroll synchronously before paint when opening episodes view or switching seasons
    useLayoutEffect(() => {
        if (!isVisible) {
            wasVisibleRef.current = false;
            return;
        }
        const justBecameVisible = !wasVisibleRef.current;
        wasVisibleRef.current = true;

        if (displayedSeason === currentSeason && activeCardRef.current) {
            if (justBecameVisible) {
                activeCardRef.current.scrollIntoView({ block: 'center', behavior: 'auto' });
            }
        } else if (listRef.current) {
            listRef.current.scrollTop = 0;
        }
    }, [isVisible, displayedSeason, currentSeason, episodes.length]);

    const handleSelectEpisode = (ep: EpisodeItem) => {
        if (displayedSeason === currentSeason && ep.episode_number === currentEpisode) {
            onBackToStreams();
            return;
        }
        const prefs = useSettingsStore.getState().preferences || {};
        const autoPlaySource = prefs.auto_play_source ?? false;

        if (!autoPlaySource) {
            const streamStore = useStreamStore.getState();
            streamStore.beginResolution({
                mediaType: 'tv',
                tmdbId: String(numId),
                seasonNumber: displayedSeason,
                episodeNumber: ep.episode_number,
                autoPlaySource: false,
                preferDrawer: true,
            });
            void streamStore.resolveStreams({
                mediaType: 'tv',
                id: numId,
                seasonNumber: displayedSeason,
                episodeNumber: ep.episode_number,
                prefs,
                autoPlaySource: false,
                preferDrawer: true,
                isStillActive: () => usePlayerStore.getState().isOpen,
            });
            onBackToStreams();
            return;
        }

        usePlayerStore.getState().saveProgress();
        setDrawerOpen(false);
        void usePlayerStore.getState().playMedia({
            mediaType: 'tv',
            id: numId,
            title: mediaTitle,
            posterPath,
            seasonNumber: displayedSeason,
            episodeNumber: ep.episode_number,
            preferDrawer: true,
        });
    };

    return (
        <div className={`player-drawer-episodes-shell ${isVisible ? '' : 'is-hidden'}`}>
            <div className="player-drawer-filter-row">
                {isLoadingSeason && (
                    <div className="player-drawer-status-pill" aria-live="polite">
                        <div className="player-drawer-loader" aria-hidden="true" />
                        <span>Loading</span>
                    </div>
                )}
                <DrawerDropdown
                    options={seasonOptions}
                    value={selectedSeason}
                    onChange={setSelectedSeason}
                    ariaLabel="Select season"
                />
            </div>

            <div
                ref={listRef}
                className={`player-drawer-body player-drawer-episodes-body ${
                    isLoadingSeason && episodes.length > 0 ? 'is-switching' : ''
                }`}
            >
                {isLoadingSeason && episodes.length === 0 ? (
                    <div className="player-drawer-empty">
                        <div className="player-drawer-loader player-drawer-loader-lg" aria-hidden="true" />
                        <span>Loading episodes...</span>
                    </div>
                ) : episodes.length === 0 ? (
                    <div className="player-drawer-empty">No episodes available</div>
                ) : (
                    episodes.map((ep) => {
                        const isPlaying =
                            displayedSeason === currentSeason && ep.episode_number === currentEpisode;
                        const isUnreleased = !isEpisodeAired(ep);
                        const runtimeText = formatRuntime(ep.runtime);
                        const stillUrl = ep.still_path
                            ? ep.still_path.startsWith('http')
                                ? ep.still_path
                                : `https://image.tmdb.org/t/p/w500${ep.still_path}`
                            : null;

                        return (
                            <button
                                key={`${displayedSeason}-${ep.id || ep.episode_number}`}
                                ref={isPlaying ? activeCardRef : undefined}
                                type="button"
                                disabled={isUnreleased}
                                className={`player-drawer-ep-card ${isPlaying ? 'is-playing' : ''} ${
                                    isUnreleased ? 'is-locked' : ''
                                }`}
                                onClick={() => !isUnreleased && handleSelectEpisode(ep)}
                            >
                                <div className="player-drawer-ep-thumb">
                                    {stillUrl ? (
                                        <img src={stillUrl} alt={ep.name} decoding="async" />
                                    ) : (
                                        <div className="player-drawer-ep-thumb-fallback">
                                            {ep.episode_number}
                                        </div>
                                    )}
                                    {!isUnreleased && (
                                        <div className="player-drawer-ep-play-overlay" aria-hidden="true">
                                            <Play size={22} fill="white" stroke="none" />
                                        </div>
                                    )}
                                </div>
                                <div className="player-drawer-ep-info">
                                    <div className="player-drawer-ep-header">
                                        <span className="player-drawer-ep-number">{ep.episode_number}</span>
                                        <span className="player-drawer-ep-name">
                                            {ep.name || `Episode ${ep.episode_number}`}
                                        </span>
                                    </div>
                                    <div className="player-drawer-ep-meta">
                                        {runtimeText && <span>{runtimeText}</span>}
                                        {ep.air_date && <span>{formatAirDate(ep.air_date)}</span>}
                                        {isUnreleased && (
                                            <span className="player-drawer-ep-unreleased">Not Released Yet</span>
                                        )}
                                    </div>
                                </div>
                                {isPlaying && (
                                    <span className="player-drawer-ep-now-playing">Now Playing</span>
                                )}
                            </button>
                        );
                    })
                )}
            </div>
        </div>
    );
};
