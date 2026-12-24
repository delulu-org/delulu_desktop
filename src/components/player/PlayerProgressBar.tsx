import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { delulu, type MediaChapter } from '@delulu/shell';

export interface PlayerProgressBarProps {
    currentTime: number;
    duration: number;
    bufferedTime: number;
    chapters?: MediaChapter[];
    isPlaying: boolean;
    onSeek: (seconds: number, exact?: boolean) => Promise<void>;
    onActivity?: () => void;
    formatTime: (seconds: number) => string;
}

export const PlayerProgressBar: React.FC<PlayerProgressBarProps> = ({
    currentTime,
    duration,
    bufferedTime,
    chapters,
    isPlaying,
    onSeek,
    onActivity,
    formatTime,
}) => {
    const progressRef = useRef<HTMLDivElement | null>(null);
    const segmentFillRefs = useRef<(HTMLDivElement | null)[]>([]);
    const scrubberRef = useRef<HTMLDivElement | null>(null);

    const isDraggingRef = useRef<boolean>(false);
    const [isDragging, setIsDragging] = useState<boolean>(false);
    const isSettlingRef = useRef<boolean>(false);
    const dragResumeRef = useRef<boolean>(false);

    const [seekPos, setSeekPos] = useState<number>(0);
    const seekPosRef = useRef<number>(0);

    const [hoverTime, setHoverTime] = useState<number | null>(null);
    const [hoverPosition, setHoverPosition] = useState<number>(0);

    // Keep seekPos in sync with currentTime when gesture does not own position
    useEffect(() => {
        if (!isDraggingRef.current && !isSettlingRef.current) {
            setSeekPos(currentTime);
            seekPosRef.current = currentTime;
        }
    }, [currentTime]);

    const getSeekFrac = useCallback(
        (clientX: number) => {
            if (!progressRef.current || !duration || duration <= 0) return null;
            const rect = progressRef.current.getBoundingClientRect();
            const frac = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
            const hoverX = Math.max(28, Math.min(rect.width - 28, clientX - rect.left));
            return { frac, hoverX };
        },
        [duration]
    );

    const handleProgressPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
        if (e.button !== 0 || !duration || duration <= 0) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);

        onActivity?.();

        isDraggingRef.current = true;
        setIsDragging(true);

        // Pause on pointer down so video doesn't drift while dragging, resume on drop
        if (isPlaying) {
            dragResumeRef.current = true;
            void delulu.player.pause().catch(() => {});
        } else {
            dragResumeRef.current = false;
        }

        const info = getSeekFrac(e.clientX);
        if (!info) return;
        const target = info.frac * duration;
        const pct = info.frac * 100;

        seekPosRef.current = target;
        setSeekPos(target);
        setHoverPosition(info.hoverX);
        setHoverTime(target);

        // Direct synchronous DOM update for 0ms visual tracking
        paintPlayed(target);
        if (scrubberRef.current) scrubberRef.current.style.left = `${pct}%`;
    };

    const handleProgressPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!duration || duration <= 0) return;
        const info = getSeekFrac(e.clientX);
        if (!info) return;
        const target = info.frac * duration;
        const pct = info.frac * 100;

        setHoverPosition(info.hoverX);
        setHoverTime(target);

        if (!isDraggingRef.current) {
            onActivity?.();
            return;
        }

        onActivity?.();

        seekPosRef.current = target;
        setSeekPos(target);

        // Synchronously update both the fill bar and scrubber handle visually
        // NO seek calls are dispatched to MPV/torrent engine while dragging to avoid overwhelming scheduler
        paintPlayed(target);
        if (scrubberRef.current) scrubberRef.current.style.left = `${pct}%`;
    };

    const handleProgressPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!isDraggingRef.current) return;
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
        }

        const info = getSeekFrac(e.clientX);
        const finalTarget = info ? info.frac * duration : seekPosRef.current;
        const pct = duration > 0 ? (finalTarget / duration) * 100 : 0;

        isDraggingRef.current = false;
        setIsDragging(false);
        isSettlingRef.current = true;
        seekPosRef.current = finalTarget;
        setSeekPos(finalTarget);

        paintPlayed(finalTarget);
        if (scrubberRef.current) scrubberRef.current.style.left = `${pct}%`;

        // Single seek dispatched strictly on pointer release (drop)
        onSeek(finalTarget, true).finally(() => {
            isSettlingRef.current = false;
            if (dragResumeRef.current) {
                dragResumeRef.current = false;
                void delulu.player.play().catch(() => {});
            }
        });

        onActivity?.();
    };

    const handleProgressPointerCancel = () => {
        if (!isDraggingRef.current) return;
        isDraggingRef.current = false;
        setIsDragging(false);
        isSettlingRef.current = false;

        if (dragResumeRef.current) {
            dragResumeRef.current = false;
            void delulu.player.play().catch(() => {});
        }

        setSeekPos(currentTime);
        seekPosRef.current = currentTime;
        onActivity?.();
    };

    const handleProgressMouseLeave = () => {
        if (!isDraggingRef.current) {
            setHoverTime(null);
        }
    };

    const progressPercent = useMemo(() => {
        return duration > 0 && isFinite(duration)
            ? Math.max(0, Math.min(100, (seekPos / duration) * 100))
            : 0;
    }, [seekPos, duration]);

    // One block per chapter; a single block when the file has none.
    const segments = useMemo(() => {
        if (!(duration > 0) || !isFinite(duration)) return [{ start: 0, end: 0 }];
        const cuts = (chapters ?? [])
            .map((c) => c.time)
            .filter((t) => t > 0 && t < duration)
            .sort((a, b) => a - b)
            .filter((t, i, all) => i === 0 || t > all[i - 1]);
        const bounds = [0, ...cuts, duration];
        return bounds.slice(0, -1).map((start, i) => ({ start, end: bounds[i + 1] }));
    }, [chapters, duration]);

    const segmentWidth = (seg: { start: number; end: number }) => {
        const span = seg.end - seg.start;
        return duration > 0 && span > 0 ? (span / duration) * 100 : 100;
    };

    const segmentFill = (seg: { start: number; end: number }, time: number) => {
        const span = seg.end - seg.start;
        if (!(span > 0)) return 0;
        return Math.max(0, Math.min(1, (time - seg.start) / span)) * 100;
    };

    const paintPlayed = (time: number) => {
        segments.forEach((seg, i) => {
            const el = segmentFillRefs.current[i];
            if (el) el.style.width = `${segmentFill(seg, time)}%`;
        });
    };

    const hoverChapterLabel = useMemo(() => {
        if (hoverTime === null || !chapters?.length) return null;
        let index = -1;
        for (let i = 0; i < chapters.length; i++) {
            if (chapters[i].time <= hoverTime) index = i;
            else break;
        }
        return index < 0 ? null : chapters[index].title || `Chapter ${index + 1}`;
    }, [hoverTime, chapters]);

    return (
        <div
            ref={progressRef}
            className={`frame-progress ${isDragging ? 'is-scrubbing' : ''}`}
            onPointerDown={handleProgressPointerDown}
            onPointerMove={handleProgressPointerMove}
            onPointerUp={handleProgressPointerUp}
            onPointerCancel={handleProgressPointerCancel}
            onMouseLeave={handleProgressMouseLeave}
        >
            {/* Chapter blocks: buffered + played fill per segment */}
            {segments.map((seg, i) => (
                <div
                    key={i}
                    className="frame-progress-segment"
                    style={{
                        left: `${duration > 0 ? (seg.start / duration) * 100 : 0}%`,
                        width: `${segmentWidth(seg)}%`,
                    }}
                >
                    <div
                        className="frame-progress-buffered"
                        style={{ width: `${segmentFill(seg, bufferedTime)}%` }}
                    />
                    <div
                        ref={(el) => {
                            segmentFillRefs.current[i] = el;
                        }}
                        className="frame-progress-played"
                        style={{ width: `${segmentFill(seg, seekPos)}%` }}
                    />
                </div>
            ))}
            {/* Scrubber handle */}
            <div
                ref={scrubberRef}
                className="frame-progress-scrubber"
                style={{ left: `${progressPercent}%` }}
            />
            {/* Hover time tooltip */}
            {hoverTime !== null && (
                <div
                    className="frame-progress-hover"
                    style={{ left: `${hoverPosition}px` }}
                >
                    <span className="frame-hover-time">{formatTime(hoverTime)}</span>
                    {hoverChapterLabel && (
                        <span className="frame-hover-chapter">{hoverChapterLabel}</span>
                    )}
                </div>
            )}
        </div>
    );
};
