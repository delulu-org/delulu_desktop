import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Funnel } from 'lucide-react';
import type { TypedStream } from '../../utils/streamSelector';
import './StreamFilterMenu.css';

export type StreamTypeFilter = 'all' | 'torrent' | 'direct';
export type QualityFilter = 'all' | '4k' | '1440p' | '1080p' | '720p';

export interface StreamFilters {
    type: StreamTypeFilter;
    quality: QualityFilter;
    minSeeders: number;
}

export const DEFAULT_STREAM_FILTERS: StreamFilters = {
    type: 'all',
    quality: 'all',
    minSeeders: 0,
};

export function hasActiveStreamFilters(f: StreamFilters): boolean {
    return f.type !== 'all' || f.quality !== 'all' || f.minSeeders > 0;
}

export function matchesStreamFilters(typed: TypedStream, f: StreamFilters): boolean {
    if (f.type !== 'all' && typed.streamType !== f.type) return false;
    if (f.quality !== 'all' && typed.resolution !== f.quality) return false;
    if (f.minSeeders > 0 && typed.streamType === 'torrent' && (typed.seeders ?? 0) < f.minSeeders) {
        return false;
    }
    return true;
}

const TYPE_OPTIONS: Array<{ value: StreamTypeFilter; label: string }> = [
    { value: 'all', label: 'All' },
    { value: 'torrent', label: 'Torrent' },
    { value: 'direct', label: 'HTTP' },
];

const QUALITY_OPTIONS: Array<{ value: QualityFilter; label: string }> = [
    { value: 'all', label: 'All' },
    { value: '4k', label: '4K' },
    { value: '1440p', label: '1440p' },
    { value: '1080p', label: '1080p' },
    { value: '720p', label: '720p' },
];

const SEEDER_OPTIONS: Array<{ value: number; label: string }> = [
    { value: 0, label: 'Any' },
    { value: 5, label: '5+' },
    { value: 20, label: '20+' },
    { value: 50, label: '50+' },
    { value: 100, label: '100+' },
];

interface StreamFilterMenuProps {
    value: StreamFilters;
    onChange: (next: StreamFilters) => void;
}

export const StreamFilterMenu: React.FC<StreamFilterMenuProps> = ({ value, onChange }) => {
    const [open, setOpen] = useState(false);
    const [pos, setPos] = useState<{ top: number; right: number }>({ top: 0, right: 0 });
    const btnRef = useRef<HTMLButtonElement>(null);
    const popoverRef = useRef<HTMLDivElement>(null);
    const isActive = hasActiveStreamFilters(value);

    useLayoutEffect(() => {
        if (!open || !btnRef.current) return;
        const updatePos = () => {
            if (!btnRef.current) return;
            const rect = btnRef.current.getBoundingClientRect();
            setPos({
                top: rect.bottom + 8,
                right: Math.max(12, window.innerWidth - rect.right),
            });
        };
        updatePos();
        window.addEventListener('resize', updatePos);
        return () => window.removeEventListener('resize', updatePos);
    }, [open]);

    useEffect(() => {
        if (!open) return;
        const onPointerDown = (e: MouseEvent) => {
            const target = e.target as Node;
            if (
                btnRef.current &&
                !btnRef.current.contains(target) &&
                popoverRef.current &&
                !popoverRef.current.contains(target)
            ) {
                setOpen(false);
            }
        };
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setOpen(false);
        };
        document.addEventListener('mousedown', onPointerDown);
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('mousedown', onPointerDown);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [open]);

    return (
        <div className="stream-filter-wrap">
            <button
                ref={btnRef}
                type="button"
                className={`stream-filter-btn ${isActive ? 'is-active' : ''}`}
                aria-label="Filter streams"
                aria-expanded={open}
                onClick={() => setOpen((p) => !p)}
            >
                <Funnel size={15} />
                {isActive && <span className="stream-filter-dot" aria-hidden="true" />}
            </button>

            {open &&
                createPortal(
                    <div
                        ref={popoverRef}
                        className="stream-filter-popover"
                        style={{ top: pos.top, right: pos.right }}
                        role="dialog"
                        aria-label="Stream filters"
                        onClick={(e) => e.stopPropagation()}
                    >
                    <div className="stream-filter-group">
                        <span className="stream-filter-label">Source</span>
                        <div className="stream-filter-chips">
                            {TYPE_OPTIONS.map((opt) => (
                                <button
                                    key={opt.value}
                                    type="button"
                                    className={`stream-filter-chip ${value.type === opt.value ? 'active' : ''}`}
                                    onClick={() => onChange({ ...value, type: opt.value })}
                                >
                                    {opt.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="stream-filter-group">
                        <span className="stream-filter-label">Quality</span>
                        <div className="stream-filter-chips">
                            {QUALITY_OPTIONS.map((opt) => (
                                <button
                                    key={opt.value}
                                    type="button"
                                    className={`stream-filter-chip ${value.quality === opt.value ? 'active' : ''}`}
                                    onClick={() => onChange({ ...value, quality: opt.value })}
                                >
                                    {opt.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="stream-filter-group">
                        <span className="stream-filter-label">Min Seeders</span>
                        <div className="stream-filter-chips">
                            {SEEDER_OPTIONS.map((opt) => (
                                <button
                                    key={opt.value}
                                    type="button"
                                    className={`stream-filter-chip ${value.minSeeders === opt.value ? 'active' : ''}`}
                                    onClick={() => onChange({ ...value, minSeeders: opt.value })}
                                >
                                    {opt.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {isActive && (
                        <button
                            type="button"
                            className="stream-filter-reset"
                            onClick={() => onChange(DEFAULT_STREAM_FILTERS)}
                        >
                            Reset filters
                        </button>
                    )}
                </div>,
                    document.body,
                )}
        </div>
    );
};
