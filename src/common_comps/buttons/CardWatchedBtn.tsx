import React from 'react';
import { Eye, EyeOff } from 'lucide-react';
import './CardBookmarkBtn.css';

interface CardWatchedBtnProps {
    isActive?: boolean;
    onClick: (e: React.MouseEvent) => void;
    className?: string;
}

export const CardWatchedBtn: React.FC<CardWatchedBtnProps> = ({
    isActive = false,
    onClick,
    className = '',
}) => {
    const label = isActive ? 'Mark as unwatched' : 'Mark as watched';

    return (
        <button
            type="button"
            className={`card-action-btn ${isActive ? 'active-watched' : ''} ${className}`}
            onClick={onClick}
            title={label}
            aria-label={label}
            aria-pressed={isActive}
        >
            {isActive ? (
                <EyeOff size={16} strokeWidth={2.2} />
            ) : (
                <Eye size={16} strokeWidth={2.2} />
            )}
        </button>
    );
};
