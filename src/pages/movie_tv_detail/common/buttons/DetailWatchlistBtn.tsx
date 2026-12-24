import React, { useState } from 'react';
import './DetailWatchlistBtn.css';

interface DetailWatchlistBtnProps {
    initialActive?: boolean;
    isActive?: boolean;
    onToggle?: (active: boolean) => void;
    className?: string;
    title?: string;
}

export const DetailWatchlistBtn: React.FC<DetailWatchlistBtnProps> = ({
    initialActive = false,
    isActive: controlledActive,
    onToggle,
    className = '',
    title,
}) => {
    const [internalActive, setInternalActive] = useState(initialActive);
    const active = controlledActive !== undefined ? controlledActive : internalActive;

    const handleClick = () => {
        const next = !active;
        if (controlledActive === undefined) {
            setInternalActive(next);
        }
        onToggle?.(next);
    };

    const tooltip = title || (active ? 'Remove from Watchlist' : 'Add to Watchlist');

    return (
        <button
            type="button"
            className={`detail-watchlist-btn ${active ? 'is-active' : ''} ${className}`}
            onClick={handleClick}
            title={tooltip}
            aria-label={tooltip}
            aria-pressed={active}
        >
            <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill={active ? '#ffffff' : 'none'}
                stroke={active ? '#ffffff' : 'currentColor'}
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
            >
                <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
            </svg>
        </button>
    );
};
