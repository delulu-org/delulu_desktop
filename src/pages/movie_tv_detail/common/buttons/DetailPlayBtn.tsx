import React from 'react';
import { Play, Loader2 } from 'lucide-react';
import './DetailPlayBtn.css';

interface DetailPlayBtnProps {
    onClick?: () => void;
    label?: string;
    disabled?: boolean;
    isLoading?: boolean;
    title?: string;
    className?: string;
}

export const DetailPlayBtn: React.FC<DetailPlayBtnProps> = ({
    onClick,
    label = 'Play',
    disabled = false,
    isLoading = false,
    title,
    className = '',
}) => {
    return (
        <button
            className={`detail-play-btn ${className} ${isLoading ? 'is-loading' : ''}`}
            onClick={onClick}
            disabled={disabled || isLoading}
            title={title}
            aria-label={label}
        >
            {isLoading ? (
                <Loader2 size={18} className="detail-play-spinner" />
            ) : (
                <Play size={18} fill="currentColor" stroke="none" />
            )}
            <span>{isLoading ? 'Loading...' : label}</span>
        </button>
    );
};
