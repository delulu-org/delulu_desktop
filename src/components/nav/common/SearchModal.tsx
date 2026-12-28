import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Film, Tv, User, X } from 'lucide-react';
import { engineApi, type SearchCard } from '@delulu/shell';
import { useActiveProfileStore } from '../../../store/useActiveProfileStore';
import { useSearchStore, type RecentSearchItem, type SearchFilterType } from '../../../store/useSearchStore';
import './SearchModal.css';

interface SearchModalProps {
    isOpen: boolean;
    onClose: () => void;
}

const EMPTY_RECENT: RecentSearchItem[] = [];
const EMPTY_QUERIES: string[] = [];
const EMPTY_QUERY_TIMES: Record<string, number> = {};

function PosterThumb({ src, alt, mediaType }: { src: string | null; alt: string; mediaType: 'movie' | 'tv' | 'person' }) {
    const [failed, setFailed] = useState(false);
    if (!src || failed) {
        return (
            <div className="sm-result-poster sm-result-placeholder">
                {mediaType === 'person' ? <User size={16} /> : mediaType === 'tv' ? <Tv size={16} /> : <Film size={16} />}
            </div>
        );
    }
    return <img src={src} alt={alt} className="sm-result-poster" onError={() => setFailed(true)} />;
}

const FILTER_OPTIONS: Array<{ value: SearchFilterType; label: string }> = [
    { value: 'all', label: 'All' },
    { value: 'movie', label: 'Movies' },
    { value: 'tv', label: 'TV' },
    { value: 'person', label: 'People' },
];

export function SearchModal({ isOpen, onClose }: SearchModalProps) {
    const [query, setQuery] = useState('');
    const [filter, setFilter] = useState<SearchFilterType>('all');
    const [isFilterOpen, setIsFilterOpen] = useState(false);
    const [results, setResults] = useState<SearchCard[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);
    const filterRef = useRef<HTMLDivElement>(null);
    const resultsQueryRef = useRef<string>('');
    const navigate = useNavigate();

    const activeProfileId = useActiveProfileStore((s) => s.activeProfile?.id ?? 'default');
    const recentSearches = useSearchStore((s) => s.recentByProfile[activeProfileId] ?? EMPTY_RECENT);
    const recentQueries = useSearchStore((s) => s.queriesByProfile[activeProfileId] ?? EMPTY_QUERIES);
    const queryTimes = useSearchStore((s) => s.queryTimesByProfile[activeProfileId] ?? EMPTY_QUERY_TIMES);
    const addRecentItem = useSearchStore((s) => s.addRecentItem);
    const removeRecentItem = useSearchStore((s) => s.removeRecentItem);
    const addRecentQuery = useSearchStore((s) => s.addRecentQuery);
    const removeRecentQuery = useSearchStore((s) => s.removeRecentQuery);
    const clearHistory = useSearchStore((s) => s.clearHistory);

    useEffect(() => {
        if (!isFilterOpen) return;
        const handleOutside = (e: MouseEvent) => {
            if (filterRef.current && !filterRef.current.contains(e.target as Node)) {
                setIsFilterOpen(false);
            }
        };
        document.addEventListener('mousedown', handleOutside);
        return () => document.removeEventListener('mousedown', handleOutside);
    }, [isFilterOpen]);

    useEffect(() => {
        if (isOpen) {
            document.body.style.overflow = 'hidden';
            inputRef.current?.focus();
            return () => { document.body.style.overflow = ''; };
        } else {
            document.body.style.overflow = '';
        }
    }, [isOpen]);

    useEffect(() => {
        const handleEscape = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        window.addEventListener('keydown', handleEscape);
        return () => window.removeEventListener('keydown', handleEscape);
    }, [onClose]);

    // Debounced search via Rust engine (guarded against out-of-order responses)
    useEffect(() => {
        const trimmed = query.trim();
        if (trimmed.length < 2) {
            resultsQueryRef.current = '';
            setResults([]);
            setIsLoading(false);
            return;
        }

        let cancelled = false;
        const t = setTimeout(async () => {
            setIsLoading(true);
            try {
                const res = await engineApi.searchCatalog(trimmed, filter);
                if (cancelled) return;
                resultsQueryRef.current = trimmed;
                if (res.type === 'Catalog') {
                    setResults(res.payload.items.slice(0, 8));
                } else {
                    setResults([]);
                }
            } catch {
                if (!cancelled) {
                    resultsQueryRef.current = trimmed;
                    setResults([]);
                }
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        }, 300);
        return () => {
            cancelled = true;
            clearTimeout(t);
        };
    }, [query, filter]);

    const handleResultClick = (item: SearchCard) => {
        addRecentItem(item);
        if (item.media_type === 'person') {
            navigate(`/person/${item.id}`);
        } else {
            navigate(`/details/${item.media_type}/${item.id}`);
        }
        onClose();
        setQuery('');
        setResults([]);
    };

    const handleRecentClick = (item: RecentSearchItem) => {
        addRecentItem({
            id: item.id,
            title: item.title,
            media_type: item.mediaType,
            poster_path: item.posterPath,
        } as SearchCard);
        if (item.mediaType === 'person') {
            navigate(`/person/${item.id}`);
        } else {
            navigate(`/details/${item.mediaType}/${item.id}`);
        }
        onClose();
        setQuery('');
    };

    const handleClearRecent = () => {
        clearHistory();
    };

    const handleSubmitSearch = async (rawQuery: string) => {
        const trimmed = rawQuery.trim();
        if (!trimmed) return;
        addRecentQuery(trimmed);
        if (resultsQueryRef.current === trimmed && results[0]) {
            addRecentItem(results[0]);
        }
        navigate(`/search?q=${encodeURIComponent(trimmed)}&type=${filter}`);
        onClose();
        setQuery('');
        setResults([]);
    };

    if (!isOpen) return null;

    const showHistory = query.trim().length < 2 && !isLoading;
    const showIdleState = showHistory && recentSearches.length === 0 && recentQueries.length === 0;

    return (
        <div className="sm-overlay" onClick={onClose}>
            <div className="sm-modal" onClick={(e) => e.stopPropagation()}>

                {/* Search bar */}
                <div className="sm-bar">
                    <div className="sm-bar-left">
                        <svg className="sm-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                            <circle cx="11" cy="11" r="7" />
                            <path d="M16.5 16.5L21 21" />
                        </svg>
                        <input
                            ref={inputRef}
                            type="text"
                            className="sm-input"
                            placeholder="What are you in the mood for?"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' && query.trim()) {
                                    e.preventDefault();
                                    handleSubmitSearch(query);
                                }
                            }}
                        />
                    </div>
                    <div className="sm-bar-right">
                        <div className="sm-filter-wrap" ref={filterRef}>
                            <button
                                type="button"
                                className="sm-filter-trigger"
                                onClick={() => setIsFilterOpen((v) => !v)}
                                aria-expanded={isFilterOpen}
                            >
                                <span>{FILTER_OPTIONS.find((o) => o.value === filter)?.label ?? 'All'}</span>
                                <svg className={`sm-filter-chevron ${isFilterOpen ? 'open' : ''}`} viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                                    <path d="M2.5 4.5L6 8l3.5-3.5" />
                                </svg>
                            </button>
                            {isFilterOpen && (
                                <div className="sm-filter-menu">
                                    {FILTER_OPTIONS.map((opt) => (
                                        <button
                                            key={opt.value}
                                            type="button"
                                            className={`sm-filter-option ${filter === opt.value ? 'active' : ''}`}
                                            onClick={() => {
                                                setFilter(opt.value);
                                                setIsFilterOpen(false);
                                            }}
                                        >
                                            {opt.label}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                <div className="sm-scroll-container">
                    <div className="sm-scroll-content">

                        {isLoading && (
                            <div className="sm-loading">
                                <div className="sm-spinner" />
                            </div>
                        )}

                        {!isLoading && results.length > 0 && (
                            <div className="sm-results">
                                {results.map(item => (
                                    <div
                                        key={`${item.id}-${item.media_type}`}
                                        className="sm-result-item"
                                        onClick={() => handleResultClick(item)}
                                    >
                                        <PosterThumb
                                            src={item.poster_path}
                                            alt={item.title}
                                            mediaType={item.media_type}
                                        />
                                        <div className="sm-result-info">
                                            <span className="sm-result-title">{item.title}</span>
                                            <span className="sm-result-type">
                                                {item.media_type === 'movie'
                                                    ? 'Movie'
                                                    : item.media_type === 'person'
                                                      ? 'Person'
                                                      : 'TV Show'}
                                            </span>
                                        </div>
                                        <svg className="sm-result-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                                            <path d="M9 18l6-6-6-6" />
                                        </svg>
                                    </div>
                                ))}
                            </div>
                        )}

                        {!isLoading && query.length >= 2 && results.length === 0 && (
                            <div className="sm-no-results">
                                No results for <em>"{query}"</em>
                            </div>
                        )}

                        {showHistory && (recentSearches.length > 0 || recentQueries.length > 0) && (
                            <div className="sm-results">
                                <div className="sm-right-header">
                                    <span className="sm-section-label">Recent</span>
                                    <button className="sm-clear-btn" onClick={handleClearRecent}>Clear</button>
                                </div>
                                {[
                                    ...recentQueries.map((q, idx) => ({
                                        kind: 'query' as const,
                                        q,
                                        ts: queryTimes[q] ?? -idx,
                                    })),
                                    ...recentSearches.map((item, idx) => ({
                                        kind: 'item' as const,
                                        item,
                                        ts: item.updatedAt ?? -1000 - idx,
                                    })),
                                ]
                                    .sort((a, b) => b.ts - a.ts)
                                    .map((entry) =>
                                        entry.kind === 'query' ? (
                                            <div
                                                key={`query-${entry.q}`}
                                                className="sm-result-item"
                                                onClick={() => {
                                                    addRecentQuery(entry.q);
                                                    navigate(`/search?q=${encodeURIComponent(entry.q)}&type=${filter}`);
                                                    onClose();
                                                    setQuery('');
                                                }}
                                            >
                                                <div className="sm-result-poster sm-result-placeholder">
                                                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                                                        <circle cx="11" cy="11" r="7" />
                                                        <path d="M16.5 16.5L21 21" />
                                                    </svg>
                                                </div>
                                                <div className="sm-result-info">
                                                    <span className="sm-result-title">{entry.q}</span>
                                                    <span className="sm-result-type">Search</span>
                                                </div>
                                                <button
                                                    type="button"
                                                    className="sm-recent-remove"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        removeRecentQuery(entry.q);
                                                    }}
                                                    aria-label={`Remove ${entry.q}`}
                                                    title="Remove"
                                                >
                                                    <X size={14} />
                                                </button>
                                            </div>
                                        ) : (
                                            <div
                                                key={`recent-${entry.item.id}-${entry.item.mediaType}`}
                                                className="sm-result-item"
                                                onClick={() => handleRecentClick(entry.item)}
                                            >
                                                <PosterThumb
                                                    src={entry.item.posterPath}
                                                    alt={entry.item.title}
                                                    mediaType={entry.item.mediaType}
                                                />
                                                <div className="sm-result-info">
                                                    <span className="sm-result-title">{entry.item.title}</span>
                                                    <span className="sm-result-type">
                                                        {entry.item.mediaType === 'movie'
                                                            ? 'Movie'
                                                            : entry.item.mediaType === 'person'
                                                              ? 'Person'
                                                              : 'TV Show'}
                                                    </span>
                                                </div>
                                                <button
                                                    type="button"
                                                    className="sm-recent-remove"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        removeRecentItem(entry.item.id, entry.item.mediaType);
                                                    }}
                                                    aria-label={`Remove ${entry.item.title}`}
                                                    title="Remove"
                                                >
                                                    <X size={14} />
                                                </button>
                                            </div>
                                        )
                                    )}
                            </div>
                        )}
                        {showIdleState && (
                            <div className="sm-no-results">Start typing to search</div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
