import React, { forwardRef, useState, useRef, useEffect, useCallback } from 'react';
import { Play, Check, CheckCheck, MoreVertical } from 'lucide-react';
import type { EpisodeItem } from '@delulu/shell';
import { RatingBadges } from '../../../../common_comps';
import './EpisodeCard.css';

export interface EpisodeCardProps {
    episode: EpisodeItem;
    fallbackImage?: string | null;
    isSelected?: boolean;
    onClick?: (episode: EpisodeItem) => void;
    imdbRating?: number | null;
    isWatched?: boolean;
    onToggleWatched?: () => void;
    isSeasonWatched?: boolean;
    onToggleSeasonWatched?: () => void;
}

const formatRuntime = (minutes: number | null): string => {
    if (!minutes || minutes <= 0) return '—';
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

export const isEpisodeAired = (episode: EpisodeItem): boolean => {
    if (!episode.air_date || !episode.air_date.trim()) return true;
    try {
        const releaseTime = new Date(`${episode.air_date.trim()}T00:00:00Z`).getTime();
        if (isNaN(releaseTime)) return true;
        return releaseTime <= Date.now();
    } catch {
        return true;
    }
};

export const EpisodeCard = forwardRef<HTMLDivElement, EpisodeCardProps>(
    (
        {
            episode,
            fallbackImage,
            isSelected = false,
            onClick,
            imdbRating,
            isWatched = false,
            onToggleWatched,
            isSeasonWatched = false,
            onToggleSeasonWatched,
        },
        ref
    ) => {
        const isUnreleased = !isEpisodeAired(episode);
        const effectiveIsWatched = !isUnreleased && isWatched;

        const [isMenuOpen, setIsMenuOpen] = useState(false);
        const [menuCoords, setMenuCoords] = useState<{ x: number; y: number } | null>(null);

        const cardRef = useRef<HTMLDivElement | null>(null);
        const menuRef = useRef<HTMLDivElement | null>(null);
        const buttonRef = useRef<HTMLButtonElement | null>(null);

        const setCardRef = useCallback(
            (node: HTMLDivElement | null) => {
                cardRef.current = node;
                if (typeof ref === 'function') {
                    ref(node);
                } else if (ref) {
                    (ref as React.MutableRefObject<HTMLDivElement | null>).current = node;
                }
            },
            [ref]
        );

        // Global dismiss listeners when menu is open
        useEffect(() => {
            if (!isMenuOpen) return;

            const handleClickOutside = (e: MouseEvent) => {
                const target = e.target as Node;
                if (
                    menuRef.current &&
                    !menuRef.current.contains(target) &&
                    buttonRef.current &&
                    !buttonRef.current.contains(target)
                ) {
                    setIsMenuOpen(false);
                }
            };

            const handleKeyDown = (e: KeyboardEvent) => {
                if (e.key === 'Escape') {
                    setIsMenuOpen(false);
                }
            };

            const handleScroll = () => {
                setIsMenuOpen(false);
            };

            const handleGlobalContextMenu = (e: MouseEvent) => {
                const target = e.target as Node;
                if (
                    menuRef.current &&
                    !menuRef.current.contains(target) &&
                    buttonRef.current &&
                    !buttonRef.current.contains(target)
                ) {
                    setIsMenuOpen(false);
                }
            };

            document.addEventListener('mousedown', handleClickOutside);
            document.addEventListener('keydown', handleKeyDown);
            window.addEventListener('scroll', handleScroll, true);
            window.addEventListener('contextmenu', handleGlobalContextMenu, true);

            return () => {
                document.removeEventListener('mousedown', handleClickOutside);
                document.removeEventListener('keydown', handleKeyDown);
                window.removeEventListener('scroll', handleScroll, true);
                window.removeEventListener('contextmenu', handleGlobalContextMenu, true);
            };
        }, [isMenuOpen]);

        const rawImg = episode.still_path || fallbackImage || '';
        const stillUrl = rawImg
            ? rawImg.startsWith('http')
                ? rawImg
                : `https://image.tmdb.org/t/p/${episode.still_path ? 'w300' : 'w780'}${rawImg}`
            : '';

        const handleClick = () => {
            if (isMenuOpen) {
                setIsMenuOpen(false);
                return;
            }
            if (isUnreleased) return;
            onClick?.(episode);
        };

        const handleContextMenu = (e: React.MouseEvent) => {
            e.preventDefault();
            e.stopPropagation();

            const card = cardRef.current;
            if (!card) return;

            const rect = card.getBoundingClientRect();
            const menuWidth = 220;
            const menuHeight = 84;

            const relX = e.clientX - rect.left;
            let relY = e.clientY - rect.top;

            if (e.clientY + menuHeight > window.innerHeight - 16) {
                relY = Math.max(8, relY - menuHeight);
            }

            const clampedX = Math.max(8, Math.min(relX, rect.width - menuWidth - 8));

            setMenuCoords({ x: clampedX, y: Math.max(4, relY) });
            setIsMenuOpen(true);
        };

        const handleMenuButtonClick = (e: React.MouseEvent) => {
            e.stopPropagation();
            e.preventDefault();
            setMenuCoords(null);
            setIsMenuOpen((prev) => !prev);
        };

        const handleItemClick = (e: React.MouseEvent, action?: () => void) => {
            e.stopPropagation();
            setIsMenuOpen(false);
            action?.();
        };

        const renderContextMenu = (isFloating: boolean) => (
            <div
                ref={menuRef}
                className={`episode-context-menu ${isFloating ? 'is-floating' : 'is-dropdown'}`}
                style={
                    isFloating && menuCoords
                        ? { left: `${menuCoords.x}px`, top: `${menuCoords.y}px` }
                        : undefined
                }
                onClick={(e) => e.stopPropagation()}
                onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                }}
                role="menu"
            >
                <button
                    type="button"
                    role="menuitem"
                    className="episode-context-menu-item"
                    disabled={isUnreleased}
                    onClick={(e) => {
                        if (isUnreleased) return;
                        handleItemClick(e, onToggleWatched);
                    }}
                >
                    <Check
                        size={15}
                        className={`episode-context-menu-icon ${effectiveIsWatched ? 'is-active' : ''}`}
                        strokeWidth={effectiveIsWatched ? 2.5 : 2}
                    />
                    <span className="episode-context-menu-label">
                        {effectiveIsWatched ? 'Mark as unwatched' : 'Mark as watched'}
                    </span>
                </button>

                <button
                    type="button"
                    role="menuitem"
                    className="episode-context-menu-item"
                    onClick={(e) => handleItemClick(e, onToggleSeasonWatched)}
                >
                    <CheckCheck
                        size={16}
                        className={`episode-context-menu-icon ${isSeasonWatched ? 'is-active' : ''}`}
                        strokeWidth={isSeasonWatched ? 2.5 : 2}
                    />
                    <span className="episode-context-menu-label">
                        {isSeasonWatched ? 'Mark this season as unwatched' : 'Mark this season as watched'}
                    </span>
                </button>
            </div>
        );

        return (
            <div
                ref={setCardRef}
                className={`episode-card ${isSelected ? 'episode-card--selected' : ''} ${isUnreleased ? 'episode-card--locked' : ''} ${effectiveIsWatched ? 'is-watched' : ''} ${isMenuOpen ? 'has-menu-open' : ''}`}
                onClick={handleClick}
                onContextMenu={handleContextMenu}
                role="button"
                tabIndex={isUnreleased ? -1 : 0}
                aria-disabled={isUnreleased}
                title={
                    isUnreleased && episode.air_date
                        ? `Releases on ${episode.air_date}`
                        : undefined
                }
                onKeyDown={(e) => {
                    if (e.key === 'Escape' && isMenuOpen) {
                        e.preventDefault();
                        setIsMenuOpen(false);
                        return;
                    }
                    if ((e.key === 'Enter' || e.key === ' ') && !isUnreleased && !isMenuOpen) {
                        e.preventDefault();
                        handleClick();
                    }
                }}
            >
                {/* Episode Thumbnail */}
                <div className="episode-thumbnail">
                    {stillUrl ? (
                        <img
                            src={stillUrl}
                            alt={episode.name}
                            loading="lazy"
                            decoding="async"
                            onError={(e) => {
                                (e.target as HTMLImageElement).style.display = 'none';
                            }}
                        />
                    ) : (
                        <div className="episode-thumbnail-placeholder" />
                    )}

                    {!isUnreleased && (
                        <div className="episode-play-overlay">
                            <Play size={28} fill="white" stroke="none" />
                        </div>
                    )}
                    {effectiveIsWatched && (
                        <span className="episode-watched-badge" title="Watched" aria-label="Watched">
                            <Check size={12} strokeWidth={3} />
                        </span>
                    )}
                </div>

                {/* Episode Info */}
                <div className="episode-info">
                    <div className="episode-header">
                        <span className="episode-number">{episode.episode_number}</span>
                        <h4 className="episode-title">{episode.name}</h4>

                        {/* Three-dot action button */}
                        <div className="episode-menu-wrapper">
                            <button
                                ref={buttonRef}
                                type="button"
                                className={`episode-menu-btn ${isMenuOpen ? 'is-active' : ''}`}
                                onClick={handleMenuButtonClick}
                                title="Episode options"
                                aria-label="Episode options"
                                aria-haspopup="menu"
                                aria-expanded={isMenuOpen}
                            >
                                <MoreVertical size={16} />
                            </button>

                            {/* Dropdown Menu (anchored under button) */}
                            {isMenuOpen && menuCoords === null && renderContextMenu(false)}
                        </div>
                    </div>

                    <div className="episode-meta">
                        <RatingBadges
                            tmdb={episode.rating}
                            imdb={imdbRating}
                            size="sm"
                            tmdbClassName="episode-tmdb-rating"
                            imdbClassName="episode-imdb-rating"
                        />
                        <span className="episode-runtime">
                            {formatRuntime(episode.runtime)}
                        </span>
                        {episode.air_date && (
                            <span className="episode-date">
                                {formatAirDate(episode.air_date)}
                            </span>
                        )}
                        {isUnreleased && (
                            <span className="episode-release-state">Not Released Yet</span>
                        )}
                    </div>

                    {episode.overview && (
                        <p className="episode-overview">{episode.overview}</p>
                    )}
                </div>

                {/* Context Menu (opened via right-click at cursor) */}
                {isMenuOpen && menuCoords !== null && renderContextMenu(true)}
            </div>
        );
    }
);

EpisodeCard.displayName = 'EpisodeCard';
