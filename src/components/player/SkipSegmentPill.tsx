import React, { useEffect, useState } from 'react';
import { SkipForward, X } from 'lucide-react';
import type { ActiveSkipPill } from '../../utils/delulu-skip';
import './SkipSegmentPill.css';

export interface SkipSegmentPillProps {
    pill: ActiveSkipPill | null;
    controlsVisible: boolean;
    onSkip: (pill: ActiveSkipPill) => void;
    onDismiss: (key: string) => void;
}

const AUTO_HIDE_MS = 8_000;

export const SkipSegmentPill: React.FC<SkipSegmentPillProps> = ({
    pill,
    controlsVisible,
    onSkip,
    onDismiss,
}) => {
    const [autoHiddenKey, setAutoHiddenKey] = useState<string | null>(null);

    useEffect(() => {
        if (!pill || controlsVisible) {
            setAutoHiddenKey(null);
            return;
        }
        const key = pill.key;
        const timer = window.setTimeout(() => {
            setAutoHiddenKey(key);
        }, AUTO_HIDE_MS);
        return () => window.clearTimeout(timer);
    }, [pill?.key, controlsVisible]);

    if (!pill) return null;
    if (!controlsVisible && autoHiddenKey === pill.key) return null;

    return (
        <div
            className={`player-skip-pill-wrap ${controlsVisible ? 'is-hud-up' : ''}`}
            onClick={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
        >
            <button
                type="button"
                className="player-skip-pill-btn"
                onClick={(e) => {
                    e.currentTarget.blur();
                    onSkip(pill);
                }}
                aria-label={pill.label}
            >
                <SkipForward size={16} strokeWidth={2.2} />
                <span>{pill.label}</span>
            </button>
            <button
                type="button"
                className="player-skip-pill-dismiss"
                onClick={(e) => {
                    e.currentTarget.blur();
                    onDismiss(pill.key);
                }}
                title="Dismiss"
                aria-label={`Dismiss ${pill.label}`}
            >
                <X size={14} strokeWidth={2.2} />
            </button>
        </div>
    );
};
