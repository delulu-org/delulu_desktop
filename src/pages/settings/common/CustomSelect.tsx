import React, { useState, useRef, useEffect, useMemo } from 'react';
import './CustomSelect.css';

export interface SelectOption {
    value: string;
    label: string;
}

interface CustomSelectProps {
    options: (string | SelectOption)[];
    value: string;
    onChange: (val: string) => void;
    ariaLabel?: string;
    className?: string;
    disabled?: boolean;
    searchable?: boolean;
    searchPlaceholder?: string;
}

export const CustomSelect: React.FC<CustomSelectProps> = ({
    options,
    value,
    onChange,
    ariaLabel,
    className = '',
    disabled = false,
    searchable = false,
    searchPlaceholder = 'Search...',
}) => {
    const [isOpen, setIsOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const containerRef = useRef<HTMLDivElement>(null);
    const searchInputRef = useRef<HTMLInputElement>(null);
    const selectedOptionRef = useRef<HTMLButtonElement>(null);

    // Normalize options to { value, label }
    const normalizedOptions: SelectOption[] = useMemo(
        () =>
            options.map((opt) =>
                typeof opt === 'string' ? { value: opt, label: opt } : opt
            ),
        [options]
    );

    const filteredOptions = useMemo(() => {
        if (!searchQuery.trim()) return normalizedOptions;
        const q = searchQuery.toLowerCase();
        return normalizedOptions.filter(
            (opt) =>
                opt.label.toLowerCase().includes(q) ||
                opt.value.toLowerCase().includes(q)
        );
    }, [normalizedOptions, searchQuery]);

    const selectedOption =
        normalizedOptions.find((opt) => opt.value === value) || normalizedOptions[0];

    // Scroll selected option into view or focus search input on open
    useEffect(() => {
        if (isOpen) {
            if (searchable && searchInputRef.current) {
                searchInputRef.current.focus();
            } else if (selectedOptionRef.current) {
                selectedOptionRef.current.scrollIntoView({ block: 'nearest' });
            }
        } else {
            setSearchQuery('');
        }
    }, [isOpen, searchable]);

    // Close on click outside and escape key
    useEffect(() => {
        if (!isOpen) return;

        const handleClickOutside = (e: MouseEvent | TouchEvent) => {
            if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
                setIsOpen(false);
            }
        };

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setIsOpen(false);
            }
        };

        document.addEventListener('pointerdown', handleClickOutside);
        document.addEventListener('keydown', handleKeyDown);

        return () => {
            document.removeEventListener('pointerdown', handleClickOutside);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [isOpen]);

    const handleSelect = (val: string) => {
        onChange(val);
        setIsOpen(false);
    };

    return (
        <div
            className={`delulu-custom-select ${isOpen ? 'open' : ''} ${disabled ? 'disabled' : ''} ${className}`}
            ref={containerRef}
        >
            <button
                type="button"
                className="delulu-custom-select-trigger"
                disabled={disabled}
                onClick={() => !disabled && setIsOpen((prev) => !prev)}
                aria-haspopup="listbox"
                aria-expanded={isOpen}
                aria-label={ariaLabel || (selectedOption ? selectedOption.label : value)}
            >
                <span className="delulu-custom-select-value">
                    {selectedOption ? selectedOption.label : value}
                </span>
                <svg
                    className={`delulu-custom-select-chevron ${isOpen ? 'rotated' : ''}`}
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                >
                    <path d="M7 10l5 5 5-5z" />
                </svg>
            </button>

            {isOpen && (
                <div className="delulu-custom-select-menu" role="listbox">
                    {searchable && (
                        <div className="delulu-custom-select-search-wrap">
                            <input
                                ref={searchInputRef}
                                type="text"
                                className="delulu-custom-select-search-input"
                                placeholder={searchPlaceholder}
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                onClick={(e) => e.stopPropagation()}
                            />
                        </div>
                    )}
                    <div className="delulu-custom-select-list">
                        {filteredOptions.length === 0 ? (
                            <div className="delulu-custom-select-empty">No results</div>
                        ) : (
                            filteredOptions.map((opt) => {
                                const isSelected = opt.value === value;
                                return (
                                    <button
                                        key={opt.value}
                                        ref={isSelected ? selectedOptionRef : undefined}
                                        type="button"
                                        role="option"
                                        aria-selected={isSelected}
                                        className={`delulu-custom-select-option ${isSelected ? 'selected' : ''}`}
                                        onClick={() => handleSelect(opt.value)}
                                    >
                                        <span>{opt.label}</span>
                                        {isSelected && (
                                            <svg
                                                className="delulu-custom-select-check"
                                                width="14"
                                                height="14"
                                                viewBox="0 0 24 24"
                                                fill="none"
                                                stroke="currentColor"
                                                strokeWidth="2.5"
                                                strokeLinecap="round"
                                                strokeLinejoin="round"
                                            >
                                                <polyline points="20 6 9 17 4 12" />
                                            </svg>
                                        )}
                                    </button>
                                );
                            })
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};
