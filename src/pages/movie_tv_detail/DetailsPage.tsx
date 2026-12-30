import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { delulu, engineApi, type DetailsPayload } from '@delulu/shell';
import { useMetaStore } from '../../store/useMetaStore';
import { usePlayerStore } from '../../store/usePlayerStore';
import { useStreamStore } from '../../store/useStreamStore';
import { useWatchingStore } from '../../store/useWatchingStore';
import { useAddonStore } from '../../store/useAddonStore';
import { resolveTvTargetEpisode } from '../../utils/continueWatching';
import { BackButton } from './common/buttons';
import { DetailHero } from './common/hero';
import { BackToTopBtn } from './common/navigation';
import { DetailsSkeleton } from './common/skeleton';
import './DetailsPage.css';

// Module-level in-memory cache to guarantee 0ms instant display on repeat visits
const detailsMemoryCache = new Map<string, DetailsPayload>();

export const DetailsPage: React.FC = () => {
    const { mediaType, id } = useParams<{ mediaType: 'movie' | 'tv'; id: string }>();
    const navigate = useNavigate();

    const cacheKey = `${mediaType}:${id}`;
    const cached = mediaType && id ? detailsMemoryCache.get(cacheKey) : null;

    const [details, setDetails] = useState<DetailsPayload | null>(cached || null);
    const [isLoading, setIsLoading] = useState<boolean>(!cached);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let isMounted = true;
        if (!mediaType || !id) return;

        // Reset lingering stream items and picker from a previous different title
        const player = usePlayerStore.getState();
        const streamState = useStreamStore.getState();
        if (!player.isOpen && streamState.resolvingTmdbId && streamState.resolvingTmdbId !== String(id)) {
            streamState.resetStreams();
        }

        const numId = parseInt(id, 10);
        if (isNaN(numId)) {
            setError('Invalid title identifier');
            setIsLoading(false);
            return;
        }

        // Sync immediately on route change so the previous title never flashes
        const cachedItem = detailsMemoryCache.get(cacheKey);
        setDetails(cachedItem || null);
        setIsLoading(!cachedItem);
        setError(null);

        (async () => {
            try {
                const res = await engineApi.getDetailsFeed(mediaType, numId);
                if (!isMounted) return;
                detailsMemoryCache.set(cacheKey, res);
                setDetails(res);
            } catch (err) {
                if (!isMounted) return;
                if (!detailsMemoryCache.has(cacheKey)) {
                    setError(typeof err === 'string' ? err : 'Failed to load details.');
                }
            } finally {
                if (isMounted) setIsLoading(false);
            }
        })();

        return () => {
            isMounted = false;
        };
    }, [mediaType, id]);

    useEffect(() => {
        if (!details) return;
        if (details.media_type === 'tv') {
            useMetaStore.getState().fetchRatings([{ media_type: 'tv', tmdb_id: details.id, s: 1 }]);
        } else {
            useMetaStore.getState().fetchRatings([{ media_type: 'movie', tmdb_id: details.id }]);
        }
    }, [details]);

    const cwItem = useWatchingStore((s) =>
        details ? s.items.find((i) => i.media_type === details.media_type && i.id === details.id) : undefined
    );
    const watchedMeta = useWatchingStore((s) =>
        details ? s.watchedMeta.get(`${details.media_type}:${details.id}`) : undefined
    );

    const [upNextSeasonEps, setUpNextSeasonEps] = React.useState<
        Array<{ episode_number: number; air_date?: string | null }>
    >([]);

    const validSeasons = React.useMemo(
        () => (details?.seasons || []).filter((s) => s.season_number > 0 && s.episode_count > 0),
        [details?.seasons]
    );

    const rawTarget = React.useMemo(() => {
        if (!details || details.media_type !== 'tv') return null;
        return resolveTvTargetEpisode(validSeasons, cwItem, watchedMeta?.watched);
    }, [details, validSeasons, cwItem, watchedMeta?.watched]);

    useEffect(() => {
        if (!details || details.media_type !== 'tv' || rawTarget?.mode !== 'up_next' || rawTarget.season <= 0) {
            setUpNextSeasonEps([]);
            return;
        }
        let cancelled = false;
        engineApi
            .getTvSeasonEpisodes(details.id, rawTarget.season)
            .then((eps) => {
                if (!cancelled) setUpNextSeasonEps(eps);
            })
            .catch(() => {
                if (!cancelled) setUpNextSeasonEps([]);
            });
        return () => {
            cancelled = true;
        };
    }, [details, rawTarget?.mode, rawTarget?.season]);

    const playLabel = React.useMemo(() => {
        if (!details) return 'Play';
        if (details.media_type === 'movie') {
            return cwItem && !cwItem.isNextUp ? 'Resume' : 'Play';
        }
        const target = resolveTvTargetEpisode(validSeasons, cwItem, watchedMeta?.watched, upNextSeasonEps);
        const ep = target.episode ?? 1;
        if (target.mode === 'resume') return `Resume S${target.season} E${ep}`;
        if (target.mode === 'up_next') return `Up Next S${target.season} E${ep}`;
        return `Play S${target.season} E${ep}`;
    }, [details, validSeasons, cwItem, watchedMeta?.watched, upNextSeasonEps]);

    const handleBack = () => {
        if (window.history.length > 1) {
            navigate(-1);
            return;
        }
        navigate('/');
    };

    const handlePlay = () => {
        if (!details) return;

        let seasonNumber: number | undefined;
        let episodeNumber: number | undefined;

        if (details.media_type === 'tv') {
            let savedSeason = 1;
            let savedEpisode = 1;
            try {
                const s = sessionStorage.getItem(`delulu-season-${details.id}`);
                const e = sessionStorage.getItem(`delulu-episode-${details.id}`);
                if (s) savedSeason = parseInt(s, 10);
                if (e) savedEpisode = parseInt(e, 10);
            } catch {
                // Ignore storage errors
            }

            const validSeasons = (details.seasons || []).filter((s) => s.season_number > 0 && s.episode_count > 0);
            const foundSeason =
                validSeasons.find((s) => s.season_number === savedSeason) ||
                validSeasons.find((s) => s.season_number > 0) ||
                validSeasons[0];

            seasonNumber = foundSeason?.season_number ?? 1;
            episodeNumber = savedEpisode || 1;
        }

        if (!useAddonStore.getState().hasStreamAddon()) return;
        usePlayerStore.getState().playMedia({
            mediaType: details.media_type,
            id: details.id,
            title: details.title,
            seasonNumber,
            episodeNumber,
        });
    };

    const handleTrailerSelect = (video: { key: string; name: string }) => {
        if (!details) return;

        usePlayerStore.getState().playTrailer({
            title: `${details.title} — ${video.name}`,
            posterPath: details.poster_path,
            backdropPath: details.backdrop_path,
            logoUrl: details.logo_url,
            fetchUrl: async () => {
                const res = await delulu.core.trailer.resolve([video.key]);
                return res?.results?.[0]?.url ?? null;
            },
        });
    };

    const handleEpisodeSelect = (
        seasonNum: number,
        episodeNum: number,
        _episodeName?: string
    ) => {
        if (!details || !useAddonStore.getState().hasStreamAddon()) return;
        usePlayerStore.getState().playMedia({
            mediaType: 'tv',
            id: details.id,
            title: details.title,
            seasonNumber: seasonNum,
            episodeNumber: episodeNum,
        });
    };

    const handleToggleWatched = (_active: boolean) => {
        // Toggle watched handler
    };

    return (
        <div className="details-page">
            <BackButton onClick={handleBack} />

            {isLoading && (
                <DetailsSkeleton isTv={mediaType === 'tv'} />
            )}

            {error && !isLoading && (
                <div className="details-error-screen">
                    <span>{error}</span>
                    <button onClick={() => window.location.reload()}>Retry</button>
                </div>
            )}

            {details && !isLoading && (
                <>
                    <DetailHero
                        details={details}
                        onPlay={handlePlay}
                        playLabel={playLabel}
                        onTrailerSelect={handleTrailerSelect}
                        onToggleWatched={handleToggleWatched}
                        onEpisodeSelect={handleEpisodeSelect}
                    />
                    {details.media_type === 'tv' && <BackToTopBtn />}
                </>
            )}
        </div>
    );
};
