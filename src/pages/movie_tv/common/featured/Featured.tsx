import { useEffect, useState, type MouseEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { type HeroItem } from '@delulu/shell';
import { MediaLogo, RatingBadges } from '../../../../common_comps';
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
    const tomatometer = useMetaStore((s) => s.getTomatometer(infoHero.media_type, infoHero.id));
    const popcornmeter = useMetaStore((s) => s.getPopcornmeter(infoHero.media_type, infoHero.id));
    const metacriticScore = useMetaStore((s) => s.getMetacriticScore(infoHero.media_type, infoHero.id));

    const baseBackdrop = baseHero.backdrop_path ?? baseHero.poster_path ?? '';
    const year = infoHero.release_year ?? '';
    const mediaLabel = infoHero.media_type === 'tv' ? 'Series' : 'Film';
    const fullOverview = getOverviewSnippet(infoHero.overview);
    const [typedOverview, setTypedOverview] = useState(fullOverview);

    useEffect(() => {
        setTypedOverview('');
        let cursor = 0;
        const timer = window.setInterval(() => {
            cursor += 1;
            setTypedOverview(fullOverview.slice(0, cursor));
            if (cursor >= fullOverview.length) {
                window.clearInterval(timer);
            }
        }, 18);
        return () => window.clearInterval(timer);
    }, [infoHero.id, textAnimKey, fullOverview]);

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
            <div className="movies-cinema-featured-info">
                <MediaLogo
                    src={infoHero.logo_url}
                    title={infoHero.title}
                    size="hero"
                    as="h1"
                    isVisible={true}
                />

                <p className="movies-cinema-overview">{typedOverview}</p>

                <div className="movies-cinema-featured-meta">
                    <RatingBadges
                        tmdb={infoHero.rating}
                        imdb={imdbRating}
                        tomatometer={tomatometer}
                        popcornmeter={popcornmeter}
                        metacritic={metacriticScore}
                        dotClassName="hero-meta-dot"
                        trailingDot={true}
                        tmdbClassName="hero-tmdb-rating"
                        imdbClassName="hero-imdb-rating"
                    />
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
