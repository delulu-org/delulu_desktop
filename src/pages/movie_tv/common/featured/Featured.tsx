import { type MouseEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { type HeroItem } from '@delulu/shell';
import { MediaLogo, TMDbRating, ImdbRating } from '../../../../common_comps';
import { useMetaStore } from '../../../../store/useMetaStore';
import './Featured.css';

interface FeaturedProps {
    baseHero: HeroItem;
    infoHero: HeroItem;
    onNext: () => void;
    onPrev?: () => void;
    textAnimKey: number;
    overlayBackdrop: string | null;
    isCanvasSliding: boolean;
    onCanvasDown: (clientX: number) => void;
    onCanvasUp: (clientX: number) => void;
    swipeDidSwipe: React.MutableRefObject<boolean>;
}

function getOverviewSnippet(overview: string): string {
    const text = overview?.trim();
    if (!text) return "A carefully selected title from tonight's curated lineup.";
    const maxLength = 180;
    if (text.length <= maxLength) return text;
    const lastSpace = text.lastIndexOf(' ', maxLength);
    return `${text.slice(0, lastSpace > 100 ? lastSpace : maxLength).trim()}...`;
}

export function Featured({
    baseHero,
    infoHero,
    onNext,
    onPrev: _onPrev,
    textAnimKey,
    overlayBackdrop,
    isCanvasSliding,
    onCanvasDown,
    onCanvasUp,
    swipeDidSwipe,
}: FeaturedProps) {
    const navigate = useNavigate();

    const imdbRating = useMetaStore((s) => s.getRating(infoHero.media_type, infoHero.id));

    const baseBackdrop = baseHero.backdrop_path ?? baseHero.poster_path ?? '';
    const year = infoHero.release_year ?? '';
    const mediaLabel = infoHero.media_type === 'tv' ? 'Series' : 'Film';

    const openDetails = () => {
        navigate(`/details/${infoHero.media_type}/${infoHero.id}`);
    };

    const onCanvasClick = (e: MouseEvent<HTMLButtonElement>) => {
        void e;
        if (swipeDidSwipe.current) {
            swipeDidSwipe.current = false;
            return;
        }
        openDetails();
    };

    return (
        <section className="movies-cinema-featured">
            {/* Info panel — bound strictly to infoHero so title and text never glitch */}
            <div
                className="movies-cinema-featured-info movies-cinema-featured-info-typing"
                key={`featured-info-${infoHero.id}-${textAnimKey}`}
            >
                <MediaLogo
                    src={infoHero.logo_url}
                    title={infoHero.title}
                    size="hero"
                    as="h1"
                    isVisible={true}
                />

                <p className="movies-cinema-overview">{getOverviewSnippet(infoHero.overview)}</p>

                <div className="movies-cinema-featured-meta">
                    {infoHero.rating != null && infoHero.rating > 0 && (
                        <>
                            <TMDbRating rating={infoHero.rating} className="hero-tmdb-rating" />
                            <span className="hero-meta-dot" />
                        </>
                    )}
                    {imdbRating != null && imdbRating > 0 && (
                        <>
                            <ImdbRating rating={imdbRating} className="hero-imdb-rating" />
                            <span className="hero-meta-dot" />
                        </>
                    )}
                    {year && (
                        <>
                            <span className="hero-year">{year}</span>
                            <span className="hero-meta-dot" />
                        </>
                    )}
                    <span className="hero-type">{mediaLabel.toUpperCase()}</span>
                </div>

                <div className="movies-cinema-featured-actions">
                    <button className="movies-cinema-btn movies-cinema-btn-primary" onClick={openDetails}>
                        Open Details
                    </button>
                    <button className="movies-cinema-btn movies-cinema-btn-ghost" onClick={onNext}>
                        Next Feature
                    </button>
                </div>
            </div>

            {/* Canvas — base image shows baseHero while overlay image slides in */}
            <button
                className="movies-cinema-featured-canvas"
                onClick={onCanvasClick}
                onMouseDown={(e) => onCanvasDown(e.clientX)}
                onTouchStart={(e) => onCanvasDown(e.touches[0].clientX)}
                onTouchEnd={(e) => {
                    if (e.changedTouches.length > 0) {
                        onCanvasUp(e.changedTouches[0].clientX);
                    }
                }}
                aria-label={`Open ${infoHero.title}`}
            >
                <img
                    className="movies-cinema-featured-image-base"
                    src={baseBackdrop}
                    alt={baseHero.title}
                />
                {overlayBackdrop && (
                    <img
                        className={`movies-cinema-featured-image-overlay ${isCanvasSliding ? 'is-sliding' : ''}`}
                        src={overlayBackdrop}
                        alt=""
                        aria-hidden="true"
                    />
                )}
            </button>
        </section>
    );
}
