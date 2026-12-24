import React, { useRef } from 'react';
import { Search, X } from 'lucide-react';
import './EpisodeSearch.css';

export interface EpisodeSearchProps {
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    className?: string;
}

export const EpisodeSearch: React.FC<EpisodeSearchProps> = ({
    value,
    onChange,
    placeholder = 'Search episodes...',
    className = '',
}) => {
    const inputRef = useRef<HTMLInputElement>(null);

    const handleClear = () => {
        onChange('');
        inputRef.current?.focus();
    };

    return (
        <div className={`episode-search-container ${className}`}>
            <Search className="episode-search-icon" size={16} strokeWidth={2} />
            <input
                ref={inputRef}
                type="text"
                className="episode-search-input"
                value={value}
                onChange={(e) => onChange(e.target.value)}
                placeholder={placeholder}
                aria-label="Search episodes"
            />
            {value.length > 0 && (
                <button
                    type="button"
                    className="episode-search-clear-btn"
                    onClick={handleClear}
                    title="Clear search"
                    aria-label="Clear search"
                >
                    <X size={14} strokeWidth={2} />
                </button>
            )}
        </div>
    );
};

