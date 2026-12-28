import React from 'react';
import { Play, X } from 'lucide-react';
import type { VideoItem } from '@delulu/shell';
import './DetailTrailerBtn.css';

interface DetailTrailerBtnProps {
    videos?: VideoItem[];
    onSelectVideo?: (video: VideoItem) => void;
    isLoading?: boolean;
    disabled?: boolean;
    className?: string;
}

type CategoryFilter = 'All' | 'Trailers' | 'Teasers';

function categoryOf(videoType: string): Exclude<CategoryFilter, 'All'> {
    return videoType === 'Teaser' ? 'Teasers' : 'Trailers';
}

function formatYearMonth(iso?: string | null): string | null {
    if (!iso) return null;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return null;
    return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

export const DetailTrailerBtn: React.FC<DetailTrailerBtnProps> = ({
    videos = [],
    onSelectVideo,
    isLoading = false,
    disabled = false,
    className = '',
}) => {
    const dialogRef = React.useRef<HTMLDialogElement>(null);
    const [filter, setFilter] = React.useState<CategoryFilter>('All');
    const [isOpen, setIsOpen] = React.useState(false);

    const hasVideos = videos.length > 0;
    const isDisabled = disabled || isLoading || !hasVideos;

    const categories: CategoryFilter[] = ['All', 'Trailers', 'Teasers'];

    const filteredVideos = React.useMemo(() => {
        if (filter === 'All') return videos;
        return videos.filter((v) => categoryOf(v.video_type) === filter);
    }, [videos, filter]);

    // Reset filter when the video list changes (e.g., navigating to another title)
    React.useEffect(() => {
        setFilter('All');
    }, [videos]);

    // Light-dismiss fallback for browsers/WebViews without <dialog closedby="any">
    React.useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

        let pressedOutside = false;
        const isOutside = (e: PointerEvent) => {
            const r = dialog.getBoundingClientRect();
            return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
        };

        const onDown = (e: PointerEvent) => {
            pressedOutside = isOutside(e);
        };
        const onUp = (e: PointerEvent) => {
            if (pressedOutside && isOutside(e)) dialog.close();
        };

        dialog.addEventListener('pointerdown', onDown);
        dialog.addEventListener('pointerup', onUp);
        return () => {
            dialog.removeEventListener('pointerdown', onDown);
            dialog.removeEventListener('pointerup', onUp);
        };
    }, []);

    const openModal = () => {
        if (isDisabled) return;
        setIsOpen(true);
        dialogRef.current?.showModal();
    };

    const closeModal = () => {
        dialogRef.current?.close();
    };

    const handleSelect = (video: VideoItem) => {
        closeModal();
        onSelectVideo?.(video);
    };

    return (
        <>
            <button
                type="button"
                className={`detail-trailer-btn ${className}`}
                onClick={openModal}
                disabled={isDisabled}
                title={hasVideos ? 'Watch Trailers & Videos' : 'No trailers available'}
                aria-label={hasVideos ? 'Watch Trailers & Videos' : 'No trailers available'}
            >
                <Play size={18} strokeWidth={2} />
                <span>{isLoading ? 'Loading...' : 'Trailer'}</span>
            </button>

            <dialog
                ref={dialogRef}
                className="trailer-modal"
                aria-label="Trailers"
                onClose={() => setIsOpen(false)}
                {...({ closedby: 'any' } as Record<string, string>)}
            >
                {isOpen && (
                    <div className="trailer-stage">
                        <header className="trailer-stage-header">
                            <nav className="trailer-stage-tabs" role="tablist" aria-label="Video categories">
                                {categories.map((tab) => (
                                    <button
                                        key={tab}
                                        type="button"
                                        role="tab"
                                        aria-selected={filter === tab}
                                        className={`trailer-stage-tab ${filter === tab ? 'active' : ''}`}
                                        onClick={() => setFilter(tab)}
                                    >
                                        {tab}
                                    </button>
                                ))}
                            </nav>

                            <button
                                type="button"
                                className="trailer-stage-close"
                                onClick={closeModal}
                                aria-label="Close trailers"
                                autoFocus
                            >
                                <X size={20} strokeWidth={1.75} />
                            </button>
                        </header>

                        <div className="trailer-stage-grid">
                            {filteredVideos.map((video) => {
                                const date = formatYearMonth(video.published_at);
                                return (
                                    <button
                                        key={video.key}
                                        type="button"
                                        className="trailer-tile"
                                        onClick={() => handleSelect(video)}
                                    >
                                        <div className="trailer-tile-media">
                                            <img
                                                src={`https://i.ytimg.com/vi/${video.key}/mqdefault.jpg`}
                                                alt=""
                                                loading="lazy"
                                                decoding="async"
                                                className="trailer-tile-thumb"
                                            />
                                        </div>
                                        <div className="trailer-tile-info">
                                            <span className="trailer-tile-title">{video.name}</span>
                                            <span className="trailer-tile-meta">
                                                {video.video_type}
                                                {date ? ` · ${date}` : ''}
                                            </span>
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                )}
            </dialog>
        </>
    );
};
