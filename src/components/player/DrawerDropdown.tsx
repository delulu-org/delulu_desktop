import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';

export interface DrawerDropdownOption<T extends string | number = string> {
    value: T;
    label: string;
}

interface DrawerDropdownProps<T extends string | number = string> {
    options: DrawerDropdownOption<T>[];
    value: T;
    onChange: (value: T) => void;
    disabled?: boolean;
    ariaLabel?: string;
}

/** Shared pill dropdown for PlayerDrawer filters and season switching. */
export function DrawerDropdown<T extends string | number = string>({
    options,
    value,
    onChange,
    disabled = false,
    ariaLabel,
}: DrawerDropdownProps<T>) {
    const [isOpen, setIsOpen] = useState(false);
    const rootRef = useRef<HTMLDivElement | null>(null);

    const activeOption = options.find((opt) => opt.value === value) || options[0];

    useEffect(() => {
        if (!isOpen) return;
        const handleOutside = (e: MouseEvent) => {
            if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleOutside);
        return () => document.removeEventListener('mousedown', handleOutside);
    }, [isOpen]);

    return (
        <div className="player-drawer-filter-wrap" ref={rootRef}>
            <button
                type="button"
                className={`player-drawer-filter-btn ${isOpen ? 'is-open' : ''}`}
                onClick={() => !disabled && setIsOpen((prev) => !prev)}
                disabled={disabled}
                aria-haspopup="listbox"
                aria-expanded={isOpen}
                aria-label={ariaLabel}
            >
                <span className="player-drawer-filter-label">{activeOption?.label ?? String(value)}</span>
                <ChevronDown size={16} className="player-drawer-filter-chevron" />
            </button>

            {isOpen && options.length > 0 && (
                <div className="player-drawer-filter-menu" role="listbox">
                    {options.map((opt) => {
                        const isActive = opt.value === value;
                        return (
                            <button
                                key={String(opt.value)}
                                type="button"
                                role="option"
                                aria-selected={isActive}
                                className={`player-drawer-filter-option ${isActive ? 'is-active' : ''}`}
                                onClick={() => {
                                    onChange(opt.value);
                                    setIsOpen(false);
                                }}
                            >
                                <span>{opt.label}</span>
                                {isActive && <span className="player-drawer-filter-dot" aria-hidden="true" />}
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
