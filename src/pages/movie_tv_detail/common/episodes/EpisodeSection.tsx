import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { CheckCheck } from 'lucide-react';
import { engineApi, type SeasonItem, type EpisodeItem } from '@delulu/shell';
import { useMetaStore } from '../../../../store/useMetaStore';
import { useWatchingStore } from '../../../../store/useWatchingStore';
import { isAirDateReleased, resolveTvTargetEpisode } from '../../../../utils/continueWatching';
import { SeasonDropdown } from './SeasonDropdown';
import { EpisodeCard, isEpisodeAired } from './EpisodeCard';
import { EpisodeSearch } from './EpisodeSearch';
import './EpisodeSection.css';

export interface EpisodeSectionProps {
    tvId: number;
    seasons: SeasonItem[];
    fallbackImage?: string | null;
    onEpisodeSelect?: (seasonNumber: number, episodeNumber: number, episodeName?: string) => void;
    onSeasonChange?: (seasonNumber: number) => void;
    initialSeason?: number;
    initialEpisode?: number;
}

// Global in-memory cache for fetched season episodes to make switching and re-visiting instant
const globalEpisodeCache = new Map<string, EpisodeItem[]>();

export const EpisodeSection: React.FC<EpisodeSectionProps> = ({
    tvId,
    seasons,
    fallbackImage,
    onEpisodeSelect,
    onSeasonChange,
    initialSeason,
    initialEpisode,
}) => {
    // Filter out Specials (season 0) and empty seasons, then sort by season number
    const validSeasons = useMemo(
        () => seasons.filter((s) => s.season_number > 0 && s.episode_count > 0).sort((a, b) => a.season_number - b.season_number),
        [seasons]
    );

    const mainSeasons = useMemo(
        () => validSeasons.filter((s) => s.season_number > 0),
        [validSeasons]
    );

    // Default to first non-special season, or first available season
    const defaultSeason = validSeasons.find((s) => s.season_number > 0) || validSeasons[0];

    const cwItem = useWatchingStore((s) => s.items.find((i) => i.media_type === 'tv' && i.id === tvId));
    const metaStatus = useWatchingStore((s) => s.watchedMeta.get(`tv:${tvId}`));

    const initialTarget = useMemo(
        () => resolveTvTargetEpisode(validSeasons, cwItem, metaStatus?.watched),
        [validSeasons, cwItem, metaStatus?.watched]
    );

    const getPersistedSeason = (): number => {
        if (initialSeason !== undefined && initialSeason > 0) return initialSeason;
        if (initialTarget.season > 0) return initialTarget.season;
        try {
            const saved = sessionStorage.getItem(`delulu-season-${tvId}`);
            if (saved) {
                const parsed = parseInt(saved, 10);
                if (parsed > 0) return parsed;
            }
        } catch {
            // Ignore storage errors
        }
        return defaultSeason?.season_number ?? 1;
    };

    const getPersistedEpisode = (): number | null => {
        if (initialEpisode !== undefined) return initialEpisode;
        if (initialTarget.episode !== null) return initialTarget.episode;
        try {
            const saved = sessionStorage.getItem(`delulu-episode-${tvId}`);
            if (saved) return parseInt(saved, 10);
        } catch {
            // Ignore storage errors
        }
        return null;
    };

    const [selectedSeason, setSelectedSeason] = useState<number>(getPersistedSeason);
    const [selectedEpisode, setSelectedEpisode] = useState<number | null>(getPersistedEpisode);
    const userInteractedRef = React.useRef(false);
    const episodesListRef = React.useRef<HTMLDivElement | null>(null);
    const [searchQuery, setSearchQuery] = useState('');

    const seasonRatings = useMetaStore((s) => s.getSeasonEpisodeRatings('tv', tvId, selectedSeason));

    const initialCacheKey = `${tvId}:s${selectedSeason}`;
    const [episodes, setEpisodes] = useState<EpisodeItem[]>(() => globalEpisodeCache.get(initialCacheKey) || []);
    const [isLoading, setIsLoading] = useState(() => !globalEpisodeCache.has(initialCacheKey));
    const [error, setError] = useState<string | null>(null);

    const resolvedTarget = useMemo(
        () => resolveTvTargetEpisode(validSeasons, cwItem, metaStatus?.watched, episodes),
        [validSeasons, cwItem, metaStatus?.watched, episodes]
    );

    // Sync auto-focused season/episode when Continue Watching or Watched Meta loads,
    // unless the user has already manually picked a season/episode.
    useEffect(() => {
        if (userInteractedRef.current) return;
        if (initialSeason === undefined && resolvedTarget.season > 0 && resolvedTarget.season !== selectedSeason) {
            setSelectedSeason(resolvedTarget.season);
        }
        if (initialEpisode === undefined && resolvedTarget.episode !== selectedEpisode) {
            setSelectedEpisode(resolvedTarget.episode);
        }
    }, [resolvedTarget, initialSeason, initialEpisode]);

    // Keep sessionStorage synced so DetailsPage.handlePlay launches the focused episode
    useEffect(() => {
        try {
            if (selectedSeason > 0) {
                sessionStorage.setItem(`delulu-season-${tvId}`, String(selectedSeason));
            }
            if (selectedEpisode !== null) {
                sessionStorage.setItem(`delulu-episode-${tvId}`, String(selectedEpisode));
            } else {
                sessionStorage.removeItem(`delulu-episode-${tvId}`);
            }
        } catch {
            // Ignore storage errors
        }
    }, [tvId, selectedSeason, selectedEpisode]);

    // Scroll the focused episode card into view once episodes finish loading
    useEffect(() => {
        if (isLoading || selectedEpisode === null || !episodesListRef.current) return;
        const idx = episodes.findIndex((ep) => ep.episode_number === selectedEpisode);
        const selectedEl = idx >= 0 ? episodesListRef.current.children[idx] : null;
        if (selectedEl instanceof HTMLElement && isAirDateReleased(episodes[idx].air_date)) {
            selectedEl.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
        }
    }, [isLoading, selectedSeason, selectedEpisode, episodes]);

    // Reset search query when season changes
    useEffect(() => {
        setSearchQuery('');
    }, [selectedSeason]);

    // Filter episodes by query (matches episode name, episode number like "1", "01", "ep 1", or overview)
    const filteredEpisodes = React.useMemo(() => {
        const query = searchQuery.trim().toLowerCase();
        if (!query) return episodes;

        const strippedNumberMatch = query.match(/^(?:episode|ep|e)?\s*#?\s*(\d+)$/i);
        const targetNumber = strippedNumberMatch ? parseInt(strippedNumberMatch[1], 10) : null;

        return episodes.filter((ep) => {
            if (targetNumber !== null && ep.episode_number === targetNumber) {
                return true;
            }
            if (String(ep.episode_number).includes(query)) {
                return true;
            }
            if (ep.name && ep.name.toLowerCase().includes(query)) {
                return true;
            }
            if (ep.overview && ep.overview.toLowerCase().includes(query)) {
                return true;
            }
            return false;
        });
    }, [episodes, searchQuery]);

    const fetchIdRef = useRef(0);
    const onSeasonChangeRef = useRef(onSeasonChange);
    onSeasonChangeRef.current = onSeasonChange;

    const prefetchSeason = useCallback(
        async (seasonNumber: number) => {
            if (!validSeasons.some((s) => s.season_number === seasonNumber)) return;
            const cacheKey = `${tvId}:s${seasonNumber}`;
            if (globalEpisodeCache.has(cacheKey)) return;

            try {
                const fetched = await engineApi.getTvSeasonEpisodes(tvId, seasonNumber);
                const sorted = [...fetched].sort(
                    (a, b) => a.episode_number - b.episode_number
                );
                globalEpisodeCache.set(cacheKey, sorted);
            } catch {
                // Background prefetch failure does not affect active UI
            }
        },
        [tvId, validSeasons]
    );

    const fetchEpisodes = useCallback(
        async (seasonNumber: number) => {
            const currentFetchId = ++fetchIdRef.current;
            const cacheKey = `${tvId}:s${seasonNumber}`;

            // Check in-memory cache first
            if (globalEpisodeCache.has(cacheKey)) {
                setEpisodes(globalEpisodeCache.get(cacheKey)!);
                setIsLoading(false);
                setError(null);
                return;
            }

            setIsLoading(true);
            setError(null);

            try {
                const fetched = await engineApi.getTvSeasonEpisodes(tvId, seasonNumber);
                if (currentFetchId !== fetchIdRef.current) return;

                const sorted = [...fetched].sort(
                    (a, b) => a.episode_number - b.episode_number
                );
                globalEpisodeCache.set(cacheKey, sorted);
                setEpisodes(sorted);

                // Prefetch adjacent seasons
                void prefetchSeason(seasonNumber - 1);
                void prefetchSeason(seasonNumber + 1);
            } catch (err) {
                if (currentFetchId === fetchIdRef.current) {
                    setError(
                        typeof err === 'string'
                            ? err
                            : 'Failed to load episodes. Please try again.'
                    );
                }
            } finally {
                if (currentFetchId === fetchIdRef.current) {
                    setIsLoading(false);
                }
            }
        },
        [tvId, prefetchSeason]
    );

    // Load episodes and ratings when selected season changes
    useEffect(() => {
        if (selectedSeason !== undefined) {
            fetchEpisodes(selectedSeason);
            useMetaStore.getState().fetchRatings([{ media_type: 'tv', tmdb_id: tvId, s: selectedSeason }]);
        }
    }, [selectedSeason, fetchEpisodes, tvId]);

    // Handle season selection from dropdown
    const handleSeasonSelect = (seasonNumber: number) => {
        userInteractedRef.current = true;
        setSelectedSeason(seasonNumber);
        onSeasonChangeRef.current?.(seasonNumber);
        try {
            sessionStorage.setItem(`delulu-season-${tvId}`, String(seasonNumber));
            sessionStorage.removeItem(`delulu-episode-${tvId}`);
        } catch {
            // Ignore storage errors
        }
    };

    // Handle episode selection click
    const handleEpisodeClick = (episode: EpisodeItem) => {
        userInteractedRef.current = true;
        setSelectedEpisode(episode.episode_number);
        try {
            sessionStorage.setItem(`delulu-season-${tvId}`, String(selectedSeason));
            sessionStorage.setItem(
                `delulu-episode-${tvId}`,
                String(episode.episode_number)
            );
        } catch {
            // Ignore storage errors
        }

        onEpisodeSelect?.(selectedSeason, episode.episode_number, episode.name);
    };

    // Watched hierarchy integration
    const mutateWatched = useWatchingStore((s) => s.mutateWatched);
    const fetchMetaStatus = useWatchingStore((s) => s.fetchMetaStatus);

    useEffect(() => {
        fetchMetaStatus('tv', tvId);
    }, [tvId, fetchMetaStatus]);

    const releasedEpisodes = useMemo(
        () => episodes.filter(isEpisodeAired),
        [episodes]
    );

    const isSeasonExplicitlyWatched = metaStatus?.watched?.seasons?.includes(selectedSeason) ?? false;
    const isTitleWatched = metaStatus?.watched?.title_watched ?? false;
    const watchedEpisodeNumbers = metaStatus?.watched?.episodes?.[String(selectedSeason)] || [];
    const watchedEpisodesSet = useMemo(() => new Set(watchedEpisodeNumbers), [watchedEpisodeNumbers]);

    const isEpisodeWatched = useCallback(
        (epNum: number) => {
            const ep = episodes.find((e) => e.episode_number === epNum);
            if (ep && !isEpisodeAired(ep)) {
                return false;
            }
            if (isTitleWatched) return true;
            if (isSeasonExplicitlyWatched) return true;
            return watchedEpisodesSet.has(epNum);
        },
        [episodes, isTitleWatched, isSeasonExplicitlyWatched, watchedEpisodesSet]
    );

    const watchedCountInSeason = useMemo(() => {
        if (releasedEpisodes.length === 0) {
            return 0;
        }
        if (isTitleWatched || isSeasonExplicitlyWatched) {
            return releasedEpisodes.length;
        }
        return releasedEpisodes.filter((ep) => watchedEpisodesSet.has(ep.episode_number)).length;
    }, [releasedEpisodes, isTitleWatched, isSeasonExplicitlyWatched, watchedEpisodesSet]);

    const isSeasonWatched = useMemo(() => {
        if (releasedEpisodes.length === 0) return false;
        if (isTitleWatched || isSeasonExplicitlyWatched) return true;
        if (watchedCountInSeason === releasedEpisodes.length) return true;
        return false;
    }, [releasedEpisodes.length, isTitleWatched, isSeasonExplicitlyWatched, watchedCountInSeason]);

    const isSeasonFullyWatched = useCallback(
        (seasonNum: number, epCount: number): boolean => {
            if (isTitleWatched) return true;
            if (metaStatus?.watched?.seasons?.includes(seasonNum)) return true;
            const watchedEps = metaStatus?.watched?.episodes?.[String(seasonNum)] || [];
            const targetEpisodes = seasonNum === selectedSeason ? releasedEpisodes : null;
            const totalEps = targetEpisodes ? targetEpisodes.length : epCount;
            return totalEps > 0 && watchedEps.length >= totalEps;
        },
        [isTitleWatched, metaStatus?.watched, selectedSeason, releasedEpisodes]
    );

    const areAllMainSeasonsWatched = useMemo(() => {
        if (mainSeasons.length === 0) return false;
        return mainSeasons.every((s) => isSeasonFullyWatched(s.season_number, s.episode_count));
    }, [mainSeasons, isSeasonFullyWatched]);

    // Automatic reconciliation: if all main seasons are watched but title_watched is false,
    // reconcile series watched state (bottom-up sync matching Delulu)
    const hasReconciledRef = useRef(false);
    useEffect(() => {
        if (!metaStatus?.watched || hasReconciledRef.current) return;
        if (mainSeasons.length > 0 && areAllMainSeasonsWatched && !isTitleWatched) {
            hasReconciledRef.current = true;
            void mutateWatched('tv', tvId, 'mark', [{ season: -1, episode: -1 }]);
        }
    }, [metaStatus?.watched, mainSeasons.length, areAllMainSeasonsWatched, isTitleWatched, mutateWatched, tvId]);

    const handleToggleEpisodeWatched = useCallback(
        async (episodeNumber: number) => {
            userInteractedRef.current = true;
            const ep = episodes.find((e) => e.episode_number === episodeNumber);
            if (ep && !isEpisodeAired(ep)) return;

            const currentlyWatched = isEpisodeWatched(episodeNumber);
            if (currentlyWatched) {
                const items: Array<{ season: number; episode: number }> = [
                    { season: selectedSeason, episode: episodeNumber },
                ];
                if (isSeasonWatched || isSeasonExplicitlyWatched) {
                    items.push({ season: selectedSeason, episode: -1 });
                }
                if (isTitleWatched || areAllMainSeasonsWatched) {
                    items.push({ season: -1, episode: -1 });
                }
                await mutateWatched('tv', tvId, 'unmark', items);
            } else {
                const items: Array<{ season: number; episode: number }> = [
                    { season: selectedSeason, episode: episodeNumber },
                ];
                const willCompleteSeason = releasedEpisodes.length > 0 && watchedCountInSeason + 1 >= releasedEpisodes.length;
                if (willCompleteSeason) {
                    items.push({ season: selectedSeason, episode: -1 });
                }

                const otherMainSeasonsWatched = mainSeasons
                    .filter((s) => s.season_number !== selectedSeason)
                    .every((s) => isSeasonFullyWatched(s.season_number, s.episode_count));

                if (willCompleteSeason && otherMainSeasonsWatched && mainSeasons.length > 0) {
                    items.push({ season: -1, episode: -1 });
                }

                await mutateWatched('tv', tvId, 'mark', items);
            }
        },
        [
            episodes,
            isEpisodeWatched,
            selectedSeason,
            isSeasonWatched,
            isSeasonExplicitlyWatched,
            isTitleWatched,
            areAllMainSeasonsWatched,
            releasedEpisodes.length,
            watchedCountInSeason,
            mainSeasons,
            isSeasonFullyWatched,
            mutateWatched,
            tvId,
        ]
    );

    const handleToggleSeasonWatched = useCallback(async () => {
        userInteractedRef.current = true;
        if (releasedEpisodes.length === 0) return;

        if (isSeasonWatched) {
            const items: Array<{ season: number; episode: number }> = [
                { season: selectedSeason, episode: -1 },
                ...episodes.map((ep) => ({ season: selectedSeason, episode: ep.episode_number })),
            ];
            if (isTitleWatched || areAllMainSeasonsWatched) {
                items.push({ season: -1, episode: -1 });
            }
            await mutateWatched('tv', tvId, 'unmark', items);
        } else {
            const items: Array<{ season: number; episode: number }> = [
                { season: selectedSeason, episode: -1 },
                ...releasedEpisodes.map((ep) => ({ season: selectedSeason, episode: ep.episode_number })),
            ];

            const otherMainSeasonsWatched = mainSeasons
                .filter((s) => s.season_number !== selectedSeason)
                .every((s) => isSeasonFullyWatched(s.season_number, s.episode_count));

            if (otherMainSeasonsWatched && mainSeasons.length > 0) {
                items.push({ season: -1, episode: -1 });
            }

            await mutateWatched('tv', tvId, 'mark', items);
        }
    }, [
        releasedEpisodes,
        isSeasonWatched,
        selectedSeason,
        episodes,
        isTitleWatched,
        areAllMainSeasonsWatched,
        mainSeasons,
        isSeasonFullyWatched,
        mutateWatched,
        tvId,
    ]);

    if (validSeasons.length === 0) {
        return null;
    }

    return (
        <div className="season-episode-selector">
            <div className="season-header-row">
                <div className="season-header-left">
                    <SeasonDropdown
                        seasons={validSeasons}
                        selectedSeason={selectedSeason}
                        onSeasonSelect={handleSeasonSelect}
                    />
                    <button
                        type="button"
                        disabled={releasedEpisodes.length === 0}
                        className={`season-mark-watched-btn ${isSeasonWatched ? 'is-watched' : watchedCountInSeason > 0 ? 'is-partial' : ''}`}
                        onClick={handleToggleSeasonWatched}
                        title={
                            releasedEpisodes.length === 0
                                ? 'No aired episodes yet'
                                : isSeasonWatched
                                ? 'Season Watched • Click to unmark'
                                : watchedCountInSeason > 0
                                ? `Mark Season as Watched (${watchedCountInSeason}/${releasedEpisodes.length} watched)`
                                : 'Mark Season as Watched'
                        }
                        aria-label={isSeasonWatched ? 'Mark season as unwatched' : 'Mark season as watched'}
                        aria-pressed={isSeasonWatched}
                    >
                        <CheckCheck size={19} strokeWidth={isSeasonWatched ? 2.4 : 2} />
                    </button>
                </div>
                <EpisodeSearch
                    value={searchQuery}
                    onChange={setSearchQuery}
                    placeholder="Search episodes..."
                />
            </div>

            <div className="episodes-list" ref={episodesListRef}>
                {isLoading && (
                    <div className="episodes-loading">
                        <div className="episodes-spinner" />
                        <span>Fetching episodes...</span>
                    </div>
                )}

                {error && !isLoading && (
                    <div className="episodes-error">
                        <span>{error}</span>
                        <button
                            type="button"
                            onClick={() => fetchEpisodes(selectedSeason)}
                        >
                            Retry
                        </button>
                    </div>
                )}

                {!isLoading && !error && episodes.length === 0 && (
                    <div className="episodes-empty">No episodes available</div>
                )}

                {!isLoading && !error && episodes.length > 0 && filteredEpisodes.length === 0 && (
                    <div className="episodes-empty">
                        <span>No episodes found matching "{searchQuery}"</span>
                        <button
                            type="button"
                            className="episodes-clear-search-btn"
                            onClick={() => setSearchQuery('')}
                        >
                            Clear search
                        </button>
                    </div>
                )}

                {!isLoading &&
                    !error &&
                    filteredEpisodes.map((episode) => (
                        <EpisodeCard
                            key={episode.id || episode.episode_number}
                            episode={episode}
                            fallbackImage={fallbackImage}
                            isSelected={selectedEpisode === episode.episode_number}
                            onClick={handleEpisodeClick}
                            imdbRating={seasonRatings?.[episode.episode_number]}
                            isWatched={isEpisodeWatched(episode.episode_number)}
                            onToggleWatched={() => handleToggleEpisodeWatched(episode.episode_number)}
                            isSeasonWatched={isSeasonWatched}
                            onToggleSeasonWatched={handleToggleSeasonWatched}
                        />
                    ))}
            </div>
        </div>
    );
};
