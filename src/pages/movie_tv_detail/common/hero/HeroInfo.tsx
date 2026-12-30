import React from 'react';
import { MediaLogo, RatingBadges } from '../../../../common_comps';
import {
    DetailPlayBtn,
    DetailTrailerBtn,
    DetailWatchlistBtn,
    DetailFavoritesBtn,
    DetailWatchedBtn,
} from '../buttons';
import { useLibraryStore } from '../../../../store/useLibraryStore';
import { useWatchingStore } from '../../../../store/useWatchingStore';
import { useMetaStore } from '../../../../store/useMetaStore';
import { useStreamStore } from '../../../../store/useStreamStore';
import { useAddonStore } from '../../../../store/useAddonStore';
import { EpisodeSection } from '../episodes';
import { CastRow } from '../cast';
import type { DetailsPayload, VideoItem } from '@delulu/shell';

interface HeroInfoProps {
    details: DetailsPayload;
    onPlay?: () => void;
    playLabel?: string;
    onTrailerSelect?: (video: VideoItem) => void;
    onToggleWatchlist?: (active: boolean) => void;
    onToggleFavorites?: (active: boolean) => void;
    onToggleWatched?: (active: boolean) => void;
    onEpisodeSelect?: (seasonNumber: number, episodeNumber: number, episodeName?: string) => void;
    onSeasonChange?: (seasonNumber: number) => void;
}

export const HeroInfo: React.FC<HeroInfoProps> = ({
    details,
    onPlay,
    playLabel,
    onTrailerSelect,
    onToggleWatchlist,
    onToggleFavorites,
    onToggleWatched,
    onEpisodeSelect,
    onSeasonChange,
}) => {
    const [isOverviewExpanded, setIsOverviewExpanded] = React.useState(false);

    const itemKey = `${details.media_type}:${details.id}`;
    const isInWatchlist = useLibraryStore((s) => s.watchlistIds.has(itemKey));
    const isFavorite = useLibraryStore((s) => s.favoriteIds.has(itemKey));
    const metaStatus = useWatchingStore((s) => s.watchedMeta.get(itemKey));
    const isWatched = metaStatus?.watched?.title_watched ?? false;
    const hasStreamAddon = useAddonStore(
        (s) =>
            s.isInitialized &&
            s.installedAddons.some(
                (a) => a.is_enabled && (a.has_direct_stream_capability || a.has_torrent_capability),
            ),
    );
    const toggleWatchlist = useLibraryStore((s) => s.toggleWatchlist);
    const toggleFavorite = useLibraryStore((s) => s.toggleFavorite);
    const toggleTitleWatched = useWatchingStore((s) => s.toggleTitleWatched);
    const fetchMetaStatus = useWatchingStore((s) => s.fetchMetaStatus);

    React.useEffect(() => {
        fetchMetaStatus(details.media_type, Number(details.id));
    }, [details.media_type, details.id, fetchMetaStatus]);

    const handleWatchlistToggle = async (active: boolean) => {
        await toggleWatchlist(details as any);
        onToggleWatchlist?.(active);
    };

    const handleFavoriteToggle = async (active: boolean) => {
        await toggleFavorite(details as any);
        onToggleFavorites?.(active);
    };

    const handleWatchedToggle = async (active: boolean) => {
        await toggleTitleWatched(details);
        onToggleWatched?.(active);
    };

    React.useEffect(() => {
        setIsOverviewExpanded(false);
    }, [details.id]);

    const seasonsCount = details.seasons?.length ?? 0;
    const runtime = details.runtime ?? 0;
    const imdbRating = useMetaStore((s) => s.getRating(details.media_type, details.id));
    const tomatometer = useMetaStore((s) => s.getTomatometer(details.media_type, details.id));
    const popcornmeter = useMetaStore((s) => s.getPopcornmeter(details.media_type, details.id));
    const metacriticScore = useMetaStore((s) => s.getMetacriticScore(details.media_type, details.id));
    const isResolving = useStreamStore(
        (s) => s.isResolvingStreams && s.resolvingTmdbId === String(details.id)
    );

    return (
        <div className="details-info">
            {/* Title / Transparent PNG Logo */}
            <div className="details-logo-wrap">
                <MediaLogo
                    src={details.logo_url}
                    title={details.title}
                    size="detail"
                    as="h1"
                    isVisible={true}
                />
            </div>

            {/* Metadata Row */}
            <div className="details-meta">
                <RatingBadges
                    tmdb={details.rating}
                    imdb={imdbRating}
                    tomatometer={tomatometer}
                    popcornmeter={popcornmeter}
                    metacritic={metacriticScore}
                    size="lg"
                    tmdbClassName="details-rating-tmdb"
                    imdbClassName="details-rating-imdb"
                />
                {details.release_year && (() => {
                    const ext = details as typeof details & { end_year?: string | null; is_ongoing?: boolean | null };
                    const isTv = details.media_type === 'tv';
                    const isOngoing = isTv && ext.is_ongoing === true;
                    const endYear = isTv && !isOngoing && ext.end_year && ext.end_year !== details.release_year
                        ? ext.end_year
                        : null;
                    return (
                        <span className="details-year" style={{ color: '#ffffff' }}>
                            {endYear ? `${details.release_year} - ${endYear}` : details.release_year}
                        </span>
                    );
                })()}
                {runtime > 0 && (
                    <span className="details-runtime">
                        {runtime > 60
                            ? `${Math.floor(runtime / 60)}h${runtime % 60 > 0 ? ` ${runtime % 60}m` : ''}`
                            : `${runtime} min`}
                    </span>
                )}
                {seasonsCount > 0 && (
                    <span className="details-seasons" style={{ color: '#ffffff', fontWeight: 600 }}>
                        {seasonsCount} Season{seasonsCount > 1 ? 's' : ''}
                    </span>
                )}
                {details.media_type === 'tv' && (details as typeof details & { is_ongoing?: boolean | null }).is_ongoing === true && (
                    <span
                        style={{
                            fontSize: '0.82rem',
                            fontWeight: 600,
                            letterSpacing: '0.02em',
                            padding: '3px 10px',
                            borderRadius: '7px',
                            color: '#fdfdfd',
                            border: '2px solid',
                        }}
                    >
                        Ongoing
                    </span>
                )}
            </div>

            {/* Genres */}
            {details.genres && details.genres.length > 0 && (
                <div className="details-genres">
                    {details.genres.map((genre: string) => (
                        <span key={genre} className="genre-tag">
                            {genre}
                        </span>
                    ))}
                </div>
            )}

            {/* Tagline */}
            {details.tagline && (
                <p className="details-tagline">"{details.tagline}"</p>
            )}

            {/* Overview */}
            {details.overview && (
                <div className="details-overview-wrap">
                    <p className={`details-overview ${isOverviewExpanded ? 'expanded' : ''}`}>
                        {details.overview}
                    </p>
                    {details.overview.length > 200 && (
                        <button
                            type="button"
                            className="details-overview-toggle"
                            onClick={() => setIsOverviewExpanded((prev) => !prev)}
                            aria-expanded={isOverviewExpanded}
                        >
                            {isOverviewExpanded ? 'Show less' : 'More'}
                        </button>
                    )}
                </div>
            )}

            {/* Action Buttons */}
            <div className="details-actions">
                {hasStreamAddon && (
                    <DetailPlayBtn onClick={onPlay} label={playLabel} isLoading={isResolving} disabled={isResolving} />
                )}
                <DetailTrailerBtn videos={details.videos} onSelectVideo={onTrailerSelect} />
                <DetailWatchlistBtn isActive={isInWatchlist} onToggle={handleWatchlistToggle} />
                <DetailFavoritesBtn isActive={isFavorite} onToggle={handleFavoriteToggle} />
                <DetailWatchedBtn isActive={isWatched} onToggle={handleWatchedToggle} />
            </div>

            {/* Cast Row */}
            {details.cast && details.cast.length > 0 && (
                <CastRow cast={details.cast} />
            )}

            {/* Seasons & Episodes for TV Shows */}
            {details.media_type === 'tv' && details.seasons && details.seasons.length > 0 && (
                <EpisodeSection
                    tvId={details.id}
                    seasons={details.seasons}
                    fallbackImage={details.backdrop_path || details.poster_path}
                    onEpisodeSelect={onEpisodeSelect}
                    onSeasonChange={onSeasonChange}
                />
            )}
        </div>
    );
};
