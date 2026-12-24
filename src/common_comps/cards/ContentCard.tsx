import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { isImageLoaded, markImageLoaded } from '../../services/imageCache';
import { CardBookmarkBtn, CardFavoriteBtn, CardWatchedBtn } from '../buttons';
import { useLibraryStore } from '../../store/useLibraryStore';
import { useWatchingStore } from '../../store/useWatchingStore';
import type { MediaCard } from '@delulu/shell';
import './ContentCard.css';

export interface ContentCardProps {
    item: MediaCard;
    showTitle?: boolean;
    size?: 'small' | 'medium' | 'large';
}

export function ContentCard({ item, showTitle = false, size = 'medium' }: ContentCardProps) {
    const navigate = useNavigate();
    const posterUrl = item.poster_path ?? '';
    const alreadyLoaded = posterUrl ? isImageLoaded(posterUrl) : false;

    const [isLoaded, setIsLoaded] = useState(alreadyLoaded);
    const [isHovered, setIsHovered] = useState(false);

    const itemKey = `${item.media_type}:${item.id}`;
    const isInWatchlist = useLibraryStore((state) => state.watchlistIds.has(itemKey));
    const isFavorite = useLibraryStore((state) => state.favoriteIds.has(itemKey));
    const isWatched = useLibraryStore((state) => state.watchedIds.has(itemKey));
    const toggleWatchlist = useLibraryStore((state) => state.toggleWatchlist);
    const toggleFavorite = useLibraryStore((state) => state.toggleFavorite);
    const toggleTitleWatched = useWatchingStore((state) => state.toggleTitleWatched);

    const ratingText = item.rating != null && Number.isFinite(item.rating)
        ? item.rating.toFixed(1) : 'N/A';

    const handleImageLoad = () => {
        if (posterUrl) markImageLoaded(posterUrl);
        setIsLoaded(true);
    };

    const handleClick = () => {
        navigate(`/details/${item.media_type}/${item.id}`);
    };

    const handleBookmarkClick = (e: React.MouseEvent) => {
        e.stopPropagation();
        toggleWatchlist(item);
    };

    const handleFavoriteClick = (e: React.MouseEvent) => {
        e.stopPropagation();
        toggleFavorite(item);
    };

    const handleWatchedClick = (e: React.MouseEvent) => {
        e.stopPropagation();
        void toggleTitleWatched(item);
    };

    return (
        <div
            className={`content-card content-card-${size}`}
            onClick={handleClick}
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
        >
            <div className="content-card-image-wrapper">
                {!isLoaded && <div className="skeleton skeleton-card" />}
                {posterUrl && (
                    <img
                        src={posterUrl}
                        alt={item.title}
                        className={`content-card-image ${isLoaded ? 'loaded' : ''}`}
                        loading="lazy"
                        decoding="async"
                        draggable={false}
                        onLoad={handleImageLoad}
                    />
                )}
                <div className="card-actions">
                    <CardBookmarkBtn isActive={isInWatchlist} onClick={handleBookmarkClick} />
                    <CardFavoriteBtn isActive={isFavorite} onClick={handleFavoriteClick} />
                    <CardWatchedBtn isActive={isWatched} onClick={handleWatchedClick} />
                </div>
                <div className={`content-card-overlay ${isHovered ? 'visible' : ''}`}>
                    <div className="content-card-info">
                        <span className="content-card-rating">★ {ratingText}</span>
                        <span className="content-card-year">{item.release_year ?? ''}</span>
                    </div>
                </div>
            </div>
            {showTitle && <h3 className="content-card-title">{item.title}</h3>}
        </div>
    );
}
