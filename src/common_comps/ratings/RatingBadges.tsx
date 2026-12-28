import React from 'react';
import type { PopcornmeterRating, TomatometerRating } from '@delulu/shell';
import { TMDbRating } from './TMDbRating';
import { ImdbRating } from './ImdbRating';
import { MetacriticBadge, PopcornmeterBadge, TomatometerBadge } from './CriticRatings';
import './ratings.css';

export interface RatingBadgesProps {
    tmdb?: number | null;
    imdb?: number | null;
    tomatometer?: TomatometerRating | null;
    popcornmeter?: PopcornmeterRating | null;
    metacritic?: number | null;
    size?: 'sm' | 'md' | 'lg';
    dotClassName?: string;
    trailingDot?: boolean;
    tmdbClassName?: string;
    imdbClassName?: string;
}

export function RatingBadges({
    tmdb,
    imdb,
    tomatometer,
    popcornmeter,
    metacritic,
    size = 'md',
    dotClassName,
    trailingDot = false,
    tmdbClassName = '',
    imdbClassName = '',
}: RatingBadgesProps) {
    const sizeClass = `rating-size-${size}`;
    const items: React.ReactNode[] = [];

    if (tmdb != null && tmdb > 0) {
        items.push(<TMDbRating key="tmdb" rating={tmdb} className={`${sizeClass} ${tmdbClassName}`.trim()} />);
    }
    if (imdb != null && imdb > 0) {
        items.push(<ImdbRating key="imdb" rating={imdb} className={`${sizeClass} ${imdbClassName}`.trim()} />);
    }
    if (tomatometer != null && tomatometer.score >= 0 && tomatometer.score <= 100) {
        items.push(<TomatometerBadge key="tomatometer" rating={tomatometer} className={sizeClass} />);
    }
    if (popcornmeter != null && popcornmeter.score >= 0 && popcornmeter.score <= 100) {
        items.push(<PopcornmeterBadge key="popcornmeter" rating={popcornmeter} className={sizeClass} />);
    }
    if (metacritic != null && metacritic >= 0 && metacritic <= 100) {
        items.push(<MetacriticBadge key="metacritic" score={metacritic} className={sizeClass} />);
    }

    if (items.length === 0) return null;

    return (
        <>
            {items.map((node, idx) => (
                <React.Fragment key={idx}>
                    {node}
                    {dotClassName && (idx < items.length - 1 || trailingDot) && (
                        <span className={dotClassName} />
                    )}
                </React.Fragment>
            ))}
        </>
    );
}
