import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Film, Tv, User } from 'lucide-react';
import { engineApi, type SearchCard } from '@delulu/shell';
import type { SearchFilterType } from '../../store/useSearchStore';
import './SearchPage.css';

const FILTER_TABS: Array<{ value: SearchFilterType; label: string }> = [
    { value: 'all', label: 'All' },
    { value: 'movie', label: 'Movies' },
    { value: 'tv', label: 'TV Shows' },
    { value: 'person', label: 'People' },
];

function SearchResultCard({ item, onClick }: { item: SearchCard; onClick: () => void }) {
    const [failed, setFailed] = useState(false);

    return (
        <button type="button" className="search-card" onClick={onClick}>
            <div className="search-card-poster">
                {!item.poster_path || failed ? (
                    <div className="search-card-placeholder">
                        {item.media_type === 'person' ? (
                            <User size={28} />
                        ) : item.media_type === 'tv' ? (
                            <Tv size={28} />
                        ) : (
                            <Film size={28} />
                        )}
                    </div>
                ) : (
                    <img
                        src={item.poster_path}
                        alt={item.title}
                        loading="lazy"
                        onError={() => setFailed(true)}
                    />
                )}
            </div>
            <div className="search-card-title" title={item.title}>
                {item.title}
            </div>
            <div className="search-card-meta">
                {[item.release_year, item.media_type === 'movie' ? 'Movie' : item.media_type === 'person' ? 'Person' : 'TV Show']
                    .filter(Boolean)
                    .join(' \u00b7 ')}
            </div>
        </button>
    );
}

export function SearchPage() {
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const query = (searchParams.get('q') ?? '').trim();
    const initialType = (searchParams.get('type') as SearchFilterType | null) ?? 'all';

    const [items, setItems] = useState<SearchCard[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [clientFilter, setClientFilter] = useState<SearchFilterType>(initialType);

    useEffect(() => {
        setClientFilter(initialType);
    }, [initialType]);

    useEffect(() => {
        if (query.length < 2) {
            setItems([]);
            return;
        }
        let cancelled = false;
        setIsLoading(true);
        engineApi
            .searchCatalog(query, initialType)
            .then((res) => {
                if (cancelled) return;
                setItems(res.type === 'Catalog' ? res.payload.items : []);
            })
            .catch(() => {
                if (!cancelled) setItems([]);
            })
            .finally(() => {
                if (!cancelled) setIsLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [query, initialType]);

    const visibleTabs = useMemo(
        () =>
            FILTER_TABS.filter(
                (tab) => tab.value === 'all' || items.some((item) => item.media_type === tab.value),
            ),
        [items],
    );

    const filteredItems = useMemo(() => {
        if (clientFilter === 'all') return items;
        return items.filter((item) => item.media_type === clientFilter);
    }, [items, clientFilter]);

    return (
        <div className="search-page">
            <div className="search-page-inner">
                <header className="search-page-header">
                    <div className="search-page-heading">
                        <span className="search-page-eyebrow">Search</span>
                        <h1 className="search-page-title">
                            {query ? `Results for \u201c${query}\u201d` : 'Search'}
                        </h1>
                    </div>
                    {visibleTabs.length > 1 && items.length > 0 && (
                        <div className="search-page-filters" role="tablist" aria-label="Filter search results">
                            {visibleTabs.map((tab) => (
                                <button
                                    key={tab.value}
                                    type="button"
                                    role="tab"
                                    aria-selected={clientFilter === tab.value}
                                    className={`search-page-pill ${clientFilter === tab.value ? 'active' : ''}`}
                                    onClick={() => setClientFilter(tab.value)}
                                >
                                    {tab.label}
                                </button>
                            ))}
                        </div>
                    )}
                </header>

                {isLoading ? (
                    <div className="search-page-grid" aria-busy="true" aria-label="Loading search results">
                        {Array.from({ length: 14 }).map((_, i) => (
                            <div key={i} className="search-skel-card">
                                <div className="search-skel-poster" />
                                <div className="search-skel-title" />
                                <div className="search-skel-meta" />
                            </div>
                        ))}
                    </div>
                ) : filteredItems.length === 0 ? (
                    <div className="search-page-empty">
                        <p>{query.length < 2 ? 'Type at least 2 characters to search.' : 'No matching titles or people found.'}</p>
                    </div>
                ) : (
                    <div className="search-page-grid">
                        {filteredItems.map((item) => (
                            <SearchResultCard
                                key={`${item.media_type}-${item.id}`}
                                item={item}
                                onClick={() =>
                                    item.media_type === 'person'
                                        ? navigate(`/person/${item.id}`)
                                        : navigate(`/details/${item.media_type}/${item.id}`)
                                }
                            />
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
