import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import Hls from 'hls.js';
import { Volume2, VolumeX } from 'lucide-react';
import { type HeroItem, type MetaSliceQueryItem } from '@delulu/shell';
import { RatingBadges, SkeletonHero, MediaLogo } from '../../../common_comps';
import { useAddonStore } from '../../../store/useAddonStore';
import { useMetaStore } from '../../../store/useMetaStore';
import { useSettingsStore } from '../../../store/useSettingsStore';
import { useWindowMinimized } from '../../../hooks/useWindowMinimized';
import './Hero.css';

interface HeroCarouselProps {
    items: HeroItem[];
    autoPlayInterval?: number;
    isLoading?: boolean;
}

const TRAILER_PLAY_DURATION = 20000;

let savedHeroIndex = 0;
let hasSettledInitialHero = false;

function isPlayableBackgroundTrailer(url: string): boolean {
    if (!url || typeof url !== 'string') return false;
    const trimmed = url.trim().toLowerCase();
    if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) return false;
    if (trimmed.includes('youtube.com') || trimmed.includes('youtu.be')) return false;
    return true;
}

export function Hero({ items, autoPlayInterval = 8000, isLoading = false }: HeroCarouselProps) {
    const navigate = useNavigate();
    const hasMeta = useAddonStore((state) => state.hasMetaAddon());
    const pauseWhenMinimized = useSettingsStore((s) => s.pauseWhenMinimized);
    const isMinimized = useWindowMinimized();

    const [currentIndex, setCurrentIndex] = useState(() => (items.length > 0 && savedHeroIndex < items.length ? savedHeroIndex : 0));
    const [isTransitioning, setIsTransitioning] = useState(false);
    const [transitionFromIndex, setTransitionFromIndex] = useState<number | null>(null);
    const [transitionToIndex, setTransitionToIndex] = useState<number | null>(null);

    const activeIndex = isTransitioning && transitionToIndex !== null ? transitionToIndex : currentIndex;
    const activeItem = items[activeIndex];
    const activeItemRef = useRef<HeroItem | undefined>(activeItem);
    activeItemRef.current = activeItem;

    const cachedTrailers = useMetaStore((s) => (activeItem ? s.getTrailers(activeItem.media_type, activeItem.id) : undefined));
    const rawImdbRating = useMetaStore((s) => (activeItem ? s.getRating(activeItem.media_type, activeItem.id) : null));
    const rawTomatometer = useMetaStore((s) => (activeItem ? s.getTomatometer(activeItem.media_type, activeItem.id) : null));
    const rawPopcornmeter = useMetaStore((s) => (activeItem ? s.getPopcornmeter(activeItem.media_type, activeItem.id) : null));
    const rawMetacritic = useMetaStore((s) => (activeItem ? s.getMetacriticScore(activeItem.media_type, activeItem.id) : null));
    const imdbRating = hasMeta ? (rawImdbRating ?? null) : null;
    const tomatometer = hasMeta ? (rawTomatometer ?? null) : null;
    const popcornmeter = hasMeta ? (rawPopcornmeter ?? null) : null;
    const metacriticScore = hasMeta ? (rawMetacritic ?? null) : null;

    const initialItem = items[currentIndex];

    const [trailerUrl, setTrailerUrl] = useState<string | null>(() => {
        if (!initialItem) return null;
        const trailers = useMetaStore.getState().getTrailers(initialItem.media_type, initialItem.id) || [];
        const valid = trailers.filter(isPlayableBackgroundTrailer);
        return valid[0] ?? null;
    });
    const [logoUrl, setLogoUrl] = useState<string | null>(() => initialItem?.logo_url ?? null);
    const [isMuted, setIsMuted] = useState(true);
    const [showTrailer, setShowTrailer] = useState(false);
    const [isVisible, setIsVisible] = useState(true);

    const canPlayTrailer = Boolean(trailerUrl);

    const [typedTitle, setTypedTitle] = useState(() => (hasSettledInitialHero && initialItem ? initialItem.title : ''));
    const [typedOverview, setTypedOverview] = useState(() => (hasSettledInitialHero && initialItem ? (initialItem.overview.length > 200 ? `${initialItem.overview.substring(0, 200)}...` : initialItem.overview) : ''));

    const [dragStart, setDragStart] = useState<number | null>(null);
    const [isDragging, setIsDragging] = useState(false);

    const containerRef = useRef<HTMLDivElement>(null);
    const videoRef = useRef<HTMLVideoElement>(null);
    const candidateIndexRef = useRef<number>(0);
    const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const transitionTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const trailerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const trailerRevealTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const titleIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const overviewIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const revealTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const typingCompleteRef = useRef(true);
    const typingUnlockTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const typingDeadlineRef = useRef(0);

    const TRANSITION_MS = 1000;
    const TITLE_TYPE_MS = 42;
    const OVERVIEW_TYPE_MS = 18;

    // ── Visibility Observer ────────────────────────────────────────────────────
    useEffect(() => {
        const el = containerRef.current;
        if (!el) return;
        const observer = new IntersectionObserver(
            ([entry]) => setIsVisible(entry.isIntersecting && entry.intersectionRatio >= 0.15),
            { threshold: [0, 0.15, 0.5] }
        );
        observer.observe(el);
        return () => observer.disconnect();
    }, [isLoading, Boolean(activeItem)]);

    const clearTrailerReveal = () => {
        if (trailerRevealTimeoutRef.current) {
            clearTimeout(trailerRevealTimeoutRef.current);
            trailerRevealTimeoutRef.current = null;
        }
    };

    const advanceToNextTrailerCandidate = () => {
        const curActive = activeItemRef.current;
        if (!curActive) return;
        const trailers = useMetaStore.getState().getTrailers(curActive.media_type, curActive.id) || [];
        const valid = trailers.filter(isPlayableBackgroundTrailer);
        const nextIdx = candidateIndexRef.current + 1;
        if (nextIdx < valid.length) {
            candidateIndexRef.current = nextIdx;
            setShowTrailer(false);
            setTrailerUrl(valid[nextIdx]);
        } else {
            setShowTrailer(false);
            setTrailerUrl(null);
        }
    };

    const startPlayback = (video: HTMLVideoElement | null) => {
        if (!video || !isVisible || isTransitioning || (pauseWhenMinimized && isMinimized)) return;
        video.muted = isMuted;
        video.play()
            .then(() => setShowTrailer(true))
            .catch((err) => console.warn('[Hero] Autoplay blocked or failed:', err));
    };

    const handleTrailerLoadedMetadata = (e: React.SyntheticEvent<HTMLVideoElement>) => {
        startPlayback(e.currentTarget);
    };

    const handleTrailerCanPlay = () => {
        startPlayback(videoRef.current);
    };

    const handleTrailerPlaying = () => {
        setShowTrailer(true);
    };

    const handleTrailerError = () => {
        console.warn('[Hero] Trailer failed to load, trying next candidate:', trailerUrl);
        advanceToNextTrailerCandidate();
    };

    // Attach HLS.js (for .m3u8) or direct src to the background trailer <video>
    useEffect(() => {
        const video = videoRef.current;
        if (!video || !trailerUrl || isTransitioning) return;

        let hls: Hls | null = null;
        if (trailerUrl.includes('.m3u8') && Hls.isSupported()) {
            hls = new Hls({
                enableWorker: true,
                capLevelToPlayerSize: true,
                maxBufferLength: 15,
                maxMaxBufferLength: 30,
                backBufferLength: 5,
                maxBufferSize: 25 * 1000 * 1000,
            });
            hls.loadSource(trailerUrl);
            hls.attachMedia(video);
            hls.on(Hls.Events.ERROR, (_evt, data) => {
                if (data.fatal) {
                    console.warn('[Hero] HLS fatal error:', data.type, data.details);
                    advanceToNextTrailerCandidate();
                }
            });
        } else {
            video.src = trailerUrl;
        }

        return () => {
            if (hls) {
                hls.destroy();
            } else {
                video.removeAttribute('src');
                video.load();
            }
        };
    }, [trailerUrl, isTransitioning]);

    useEffect(() => {
        const shouldPlay = isVisible && !(pauseWhenMinimized && isMinimized);
        if (shouldPlay && trailerUrl) {
            startPlayback(videoRef.current);
        } else if (videoRef.current) {
            videoRef.current.pause();
        }
    }, [isVisible, trailerUrl, isTransitioning, isMinimized, pauseWhenMinimized]);

    // Pause the background trailer while the window is minimized (same setting as the player).
    const wasMinimizedRef = useRef(false);
    useEffect(() => {
        if (!pauseWhenMinimized) return;
        if (isMinimized) {
            wasMinimizedRef.current = true;
            videoRef.current?.pause();
        } else if (wasMinimizedRef.current) {
            wasMinimizedRef.current = false;
            startPlayback(videoRef.current);
        }
    }, [isMinimized, pauseWhenMinimized]);

    useEffect(() => {
        if (videoRef.current) {
            videoRef.current.muted = isMuted;
        }
    }, [isMuted]);

    // ── Trailer reveal fallback: ensure video fades in if playing ──
    useEffect(() => {
        clearTrailerReveal();
        if (trailerUrl && !isTransitioning) {
            trailerRevealTimeoutRef.current = setTimeout(() => {
                const video = videoRef.current;
                if (video && !video.paused) {
                    setShowTrailer(true);
                }
            }, 1200);
        }
        return clearTrailerReveal;
    }, [trailerUrl, isTransitioning]);

    // ── Update logo & trailer candidates when active item or cached trailers changes ──────
    useEffect(() => {
        if (!activeItem || items.length === 0) return;
        setLogoUrl(activeItem.logo_url ?? null);

        const valid = (cachedTrailers || []).filter(isPlayableBackgroundTrailer);
        candidateIndexRef.current = 0;
        if (valid.length > 0) {
            setShowTrailer(false);
            setTrailerUrl(valid[0]);
        } else {
            setShowTrailer(false);
            setTrailerUrl(null);
        }
    }, [activeIndex, activeItem, cachedTrailers]);

    // ── Sequential Meta Pipeline: Trailers + Ratings ─────────────────────────
    useEffect(() => {
        if (!items || items.length === 0) return;

        const heroSlice = items.slice(0, 5);
        const queryItems: MetaSliceQueryItem[] = heroSlice.map((item) => ({
            media_type: item.media_type,
            tmdb_id: item.id,
        }));

        void useMetaStore.getState().fetchTrailers(queryItems);
        if (hasMeta) {
            void useMetaStore.getState().fetchRatings(queryItems);
        }
    }, [items, hasMeta]);

    // ── Trailer auto-advance timer ─────────────────────────────────────────────
    useEffect(() => {
        if (trailerTimerRef.current) clearTimeout(trailerTimerRef.current);
        if (showTrailer && isVisible) {
            trailerTimerRef.current = setTimeout(() => handleNext(), TRAILER_PLAY_DURATION);
        }
        return () => { if (trailerTimerRef.current) clearTimeout(trailerTimerRef.current); };
    }, [showTrailer, isVisible]);

    // ── Auto-advance ──────────────────────────────────────────────────────────
    useEffect(() => {
        if (items.length <= 1 || !isVisible) return;
        // Old-app gate: while a trailer candidate is up, the 20s trailer timer owns advancement.
        // Keeping trailerUrl the only gate (not showTrailer) also stops candidate churn from
        // recreating the interval and starving it below its 8s period.
        if (trailerUrl) return;

        intervalRef.current = setInterval(() => {
            if (isTransitioning) return;
            if (!typingCompleteRef.current && Date.now() < typingDeadlineRef.current) return;
            handleNext();
        }, autoPlayInterval);

        return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
    }, [currentIndex, items.length, autoPlayInterval, isTransitioning, trailerUrl, isVisible]);

    // ── Typewriter ────────────────────────────────────────────────────────────
    useEffect(() => {
        if (!activeItem) return;
        const fullTitle = activeItem.title;
        const fullOverview = activeItem.overview.length > 200
            ? `${activeItem.overview.substring(0, 200)}...`
            : activeItem.overview;

        if (hasSettledInitialHero && !isTransitioning) {
            setTypedTitle(fullTitle);
            setTypedOverview(fullOverview);
            typingCompleteRef.current = true;
            return;
        }

        [titleIntervalRef, overviewIntervalRef].forEach(r => { if (r.current) clearInterval(r.current); });
        [revealTimeoutRef, typingUnlockTimeoutRef].forEach(r => { if (r.current) clearTimeout(r.current); });

        setTypedTitle(''); setTypedOverview('');
        typingCompleteRef.current = false;

        const maxBlockMs = 4000;
        typingDeadlineRef.current = Date.now() + maxBlockMs;
        typingUnlockTimeoutRef.current = setTimeout(() => { typingCompleteRef.current = true; }, maxBlockMs);

        let titleCursor = 0;
        titleIntervalRef.current = setInterval(() => {
            titleCursor += 1;
            setTypedTitle(fullTitle.slice(0, titleCursor));
            if (titleCursor >= fullTitle.length) {
                clearInterval(titleIntervalRef.current!); titleIntervalRef.current = null;
            }
        }, TITLE_TYPE_MS);

        let oCursor = 0;
        overviewIntervalRef.current = setInterval(() => {
            oCursor += 2;
            setTypedOverview(fullOverview.slice(0, oCursor));
            if (oCursor >= fullOverview.length) {
                clearInterval(overviewIntervalRef.current!);
                overviewIntervalRef.current = null;
                typingCompleteRef.current = true;
                hasSettledInitialHero = true;
                savedHeroIndex = activeIndex;
            }
        }, OVERVIEW_TYPE_MS);

        return () => {
            if (titleIntervalRef.current) clearInterval(titleIntervalRef.current);
            if (overviewIntervalRef.current) clearInterval(overviewIntervalRef.current);
            if (revealTimeoutRef.current) clearTimeout(revealTimeoutRef.current);
            if (typingUnlockTimeoutRef.current) clearTimeout(typingUnlockTimeoutRef.current);
        };
    }, [activeIndex, activeItem]);

    useEffect(() => {
        return () => {
            if (transitionTimeoutRef.current) clearTimeout(transitionTimeoutRef.current);
        };
    }, []);

    // ── Slide transition ──────────────────────────────────────────────────────
    const startSlideTransition = (target: 'next' | 'prev' | number) => {
        if (isTransitioning || items.length <= 1) return;
        const toIndex = typeof target === 'number'
            ? target
            : target === 'next'
                ? (currentIndex + 1) % items.length
                : (currentIndex - 1 + items.length) % items.length;
        if (toIndex === currentIndex) return;

        setTransitionFromIndex(currentIndex);
        setTransitionToIndex(toIndex);
        setIsTransitioning(true);
        clearTrailerReveal();
        setShowTrailer(false);
        setTrailerUrl(null);
        candidateIndexRef.current = 0;
        transitionTimeoutRef.current = setTimeout(() => {
            setCurrentIndex(toIndex);
            savedHeroIndex = toIndex;
            hasSettledInitialHero = true;
            setTransitionFromIndex(null);
            setTransitionToIndex(null);
            setIsTransitioning(false);
        }, TRANSITION_MS);
    };

    const handleNext = () => startSlideTransition('next');
    const handlePrev = () => startSlideTransition('prev');

    const handleDragStart = (clientX: number) => {
        setDragStart(clientX);
        setIsDragging(true);
        if (intervalRef.current) clearInterval(intervalRef.current);
        if (trailerTimerRef.current) clearTimeout(trailerTimerRef.current);
    };

    const handleDragEnd = (clientX: number) => {
        if (dragStart === null) return;
        const diff = dragStart - clientX;
        if (Math.abs(diff) > 50) { if (diff > 0) handleNext(); else handlePrev(); }
        setDragStart(null);
        setIsDragging(false);
    };

    if (isLoading || !activeItem) {
        return <SkeletonHero />;
    }

    const bgImage = activeItem.backdrop_path ?? activeItem.poster_path ?? '';

    return (
        <div
            ref={containerRef}
            className={`hero-carousel ${isDragging ? 'hero-carousel-dragging' : ''}`}
            onMouseDown={(e) => handleDragStart(e.clientX)}
            onMouseUp={(e) => handleDragEnd(e.clientX)}
            onMouseLeave={() => { if (isDragging) { setDragStart(null); setIsDragging(false); } }}
            onTouchStart={(e) => handleDragStart(e.touches[0].clientX)}
            onTouchEnd={(e) => { if (e.changedTouches.length > 0) handleDragEnd(e.changedTouches[0].clientX); }}
        >
            {/* Permanent backdrop stage: unbroken Ken Burns zoom that never resets */}
            <div className="hero-backdrop-stage">
                {!isTransitioning && (
                    <div className="hero-backdrop hero-backdrop-static" style={{ backgroundImage: `url(${bgImage})` }} />
                )}

                {isTransitioning && transitionFromIndex !== null && transitionToIndex !== null && (
                    <>
                        <div
                            className="hero-backdrop hero-backdrop-from"
                            style={{
                                backgroundImage: `url(${items[transitionFromIndex]?.backdrop_path ?? items[transitionFromIndex]?.poster_path ?? ''})`
                            }}
                        />
                        <div
                            className="hero-backdrop hero-backdrop-to"
                            style={{
                                backgroundImage: `url(${items[transitionToIndex]?.backdrop_path ?? items[transitionToIndex]?.poster_path ?? ''})`
                            }}
                        />
                    </>
                )}
            </div>

            {canPlayTrailer && !isTransitioning && (
                <div className={`hero-trailer-container ${showTrailer ? 'is-visible' : ''}`}>
                    <video
                        ref={videoRef}
                        key={trailerUrl}
                        className="hero-trailer-video"
                        autoPlay={isVisible && !(pauseWhenMinimized && isMinimized)}
                        muted={isMuted}
                        loop
                        playsInline
                        onLoadedMetadata={handleTrailerLoadedMetadata}
                        onCanPlay={handleTrailerCanPlay}
                        onPlaying={handleTrailerPlaying}
                        onError={handleTrailerError}
                    />
                </div>
            )}

            <div className="hero-gradient" /><div className="hero-gradient-bottom" />

            <div className="hero-content">
                <div className="hero-eyebrow">
                    <span className="hero-eyebrow-text">Featured {activeItem.media_type === 'movie' ? 'Movie' : 'Series'}</span>
                    <span className="hero-eyebrow-line" />
                </div>

                <MediaLogo
                    src={activeItem?.logo_url ?? logoUrl}
                    title={typedTitle || activeItem.title}
                    size="hero"
                    isVisible={true}
                />

                <div className="hero-meta">
                    <RatingBadges
                        tmdb={activeItem.rating}
                        imdb={imdbRating}
                        tomatometer={tomatometer}
                        popcornmeter={popcornmeter}
                        metacritic={metacriticScore}
                        dotClassName="hero-meta-dot"
                        trailingDot={Boolean(activeItem.release_year || activeItem.media_type)}
                        tmdbClassName="hero-tmdb-rating"
                        imdbClassName="hero-imdb-rating"
                    />
                    {activeItem.release_year && (
                        <>
                            <span className="hero-year">{activeItem.release_year}</span>
                            <span className="hero-meta-dot" />
                        </>
                    )}
                    <span className="hero-type">{activeItem.media_type.toUpperCase()}</span>
                </div>

                <p className="hero-overview">{typedOverview}</p>

                <div className="hero-buttons">
                    <button className="hero-btn-ghost" onClick={() => navigate(`/details/${activeItem.media_type}/${activeItem.id}`)}>
                        More Info
                    </button>
                    {canPlayTrailer && showTrailer && (
                        <button className="hero-btn-mute" onClick={(e) => { e.stopPropagation(); setIsMuted(!isMuted); }}>
                            {isMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
                        </button>
                    )}
                </div>
            </div>

            {items.length > 1 && (
                <div className="hero-dots">
                    {items.map((_, i) => (
                        <button
                            key={i}
                            className={`hero-dot ${i === activeIndex ? 'hero-dot-active' : ''}`}
                            onClick={(e) => {
                                e.stopPropagation();
                                if (i !== currentIndex && !isTransitioning) startSlideTransition(i);
                            }}
                        />
                    ))}
                </div>
            )}
        </div>
    );
}
