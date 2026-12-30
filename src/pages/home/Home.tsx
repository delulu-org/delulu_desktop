import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { engineApi, type HomeFeed, type MediaCard, type HeroItem } from '@delulu/shell';
import { usePlayerStore } from '../../store/usePlayerStore';
import { useAddonStore } from '../../store/useAddonStore';
import { useWatchingStore, type ContinueWatchingItem } from '../../store/useWatchingStore';
import { Hero } from './hero';
import { ContinueWatching } from './continue_watching';
import { WhatsBurning } from './whats_burning';
import { HowRUFeeling } from './how_r_u_feeling';
import { ContentRow } from './common';
import './Home.css';

// Module-level cache so re-renders don't re-fetch
let cachedFeed: HomeFeed | null = null;

export function Home() {
    const navigate = useNavigate();
    const [feed, setFeed] = useState<HomeFeed | null>(cachedFeed);
    const [isLoading, setIsLoading] = useState(cachedFeed === null);
    const continueWatchingItems = useWatchingStore((s) => s.items);

    const fetchFeed = useCallback(async () => {
        try {
            const data = await engineApi.getHomeFeed();
            cachedFeed = data;
            setFeed(data);
        } catch (err) {
            console.error('[Home] Failed to load home feed:', err);
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        if (!cachedFeed) fetchFeed();
        useWatchingStore.getState().fetchContinueWatching();
    }, [fetchFeed]);

    const handleNavigate = (type: 'movie' | 'tv', id: number) => {
        navigate(`/details/${type}/${id}`);
    };

    const handleResume = (item: ContinueWatchingItem) => {
        if (!useAddonStore.getState().hasStreamAddon()) {
            navigate(`/details/${item.media_type}/${item.id}`);
            return;
        }
        usePlayerStore.getState().playMedia({
            mediaType: item.media_type,
            id: item.id,
            title: item.title,
            posterPath: item.poster_path,
            seasonNumber: item.season_number,
            episodeNumber: item.episode_number,
            startTime: item.current_time_sec,
        });
    };

    const handleDeleteContinueWatching = async (e: React.MouseEvent, item: ContinueWatchingItem) => {
        e.preventDefault();
        e.stopPropagation();
        await useWatchingStore.getState().removeItem(
            item.media_type,
            item.id,
            item.season_number,
            item.episode_number
        );
    };

    const heroItems: HeroItem[] = feed?.hero_items ?? [];
    const whatsBurning: MediaCard[] = feed?.whats_burning ?? [];
    const trending: MediaCard[] = feed?.trending ?? [];
    const popularMovies: MediaCard[] = feed?.popular_movies ?? [];
    const popularTv: MediaCard[] = feed?.popular_tv ?? [];
    const topRated: MediaCard[] = feed?.top_rated ?? [];

    return (
        <div className="home-page">
            <Hero items={heroItems} isLoading={isLoading} />

            <div className="home-content">
                {!isLoading && continueWatchingItems.length > 0 && (
                    <ContinueWatching
                        items={continueWatchingItems}
                        onResume={handleResume}
                        onDelete={handleDeleteContinueWatching}
                    />
                )}

                <WhatsBurning items={whatsBurning} onNavigate={handleNavigate} isLoading={isLoading} />
                <ContentRow label="Trending" title="Trending Now" items={trending} isLoading={isLoading} />
                {!isLoading && <HowRUFeeling items={trending} onNavigate={handleNavigate} />}
                <ContentRow label="Cinema" title="Popular Movies" items={popularMovies} isLoading={isLoading} />
                <ContentRow label="Television" title="Popular TV Shows" items={popularTv} isLoading={isLoading} />
                <ContentRow label="Acclaimed" title="Top Rated Movies" items={topRated} isLoading={isLoading} />
            </div>
        </div>
    );
}
