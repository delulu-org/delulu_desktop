import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import './DetailWatchedBtn.css';

interface DetailWatchedBtnProps {
    initialActive?: boolean;
    isActive?: boolean;
    onToggle?: (active: boolean) => void;
    className?: string;
    title?: string;
}

export const DetailWatchedBtn: React.FC<DetailWatchedBtnProps> = ({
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

    const tooltip = title || (active ? 'Mark as unwatched' : 'Mark as watched');

    return (
        <button
            type="button"
            className={`detail-watched-btn ${active ? 'is-active' : ''} ${className}`}
            onClick={handleClick}
            title={tooltip}
            aria-label={tooltip}
            aria-pressed={active}
        >
            {active ? (
                <EyeOff size={20} strokeWidth={2} />
            ) : (
                <Eye size={20} strokeWidth={2} />
            )}
        </button>
    );
};
