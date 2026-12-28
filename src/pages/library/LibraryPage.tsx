import React, { useState, useEffect } from 'react';
import { useLibraryStore } from '../../store/useLibraryStore';
import { ContentCard } from '../../common_comps/cards';
import './LibraryPage.css';

type LibraryTab = 'watchlist' | 'favorites' | 'watched';

export const LibraryPage: React.FC = () => {
    const [activeTab, setActiveTab] = useState<LibraryTab>('watchlist');

    const watchlistIds = useLibraryStore((s) => s.watchlistIds);
    const favoriteIds = useLibraryStore((s) => s.favoriteIds);
    const watchedIds = useLibraryStore((s) => s.watchedIds);
    const watchlistCards = useLibraryStore((s) => s.watchlistCards);
    const favoriteCards = useLibraryStore((s) => s.favoriteCards);
    const watchedCards = useLibraryStore((s) => s.watchedCards);
    const isLoadingCards = useLibraryStore((s) => s.isLoadingCards);
    const hasFetchedLibrary = useLibraryStore((s) => s.hasFetchedLibrary);

    const fetchLibraryCards = useLibraryStore((s) => s.fetchLibraryCards);

    useEffect(() => {
        if (!hasFetchedLibrary) {
            fetchLibraryCards();
        }
    }, [hasFetchedLibrary, fetchLibraryCards]);

    const activeCards =
        activeTab === 'watchlist'
            ? watchlistCards
            : activeTab === 'favorites'
            ? favoriteCards
            : watchedCards;
    const currentCount =
        activeTab === 'watchlist'
            ? watchlistIds.size
            : activeTab === 'favorites'
            ? favoriteIds.size
            : watchedIds.size;

    return (
        <div className="library-page">
            <div className="library-container">
                {/* Header & Tabs */}
                <header className="library-header">
                    <h1 className="library-title">Library</h1>

                    <div className="library-tabs" role="tablist">
                        <button
                            type="button"
                            role="tab"
                            aria-selected={activeTab === 'watchlist'}
                            className={`library-tab-btn ${activeTab === 'watchlist' ? 'active' : ''}`}
                            onClick={() => setActiveTab('watchlist')}
                        >
                            <span>Watchlist</span>
                            <span className="library-tab-badge">{watchlistIds.size}</span>
                        </button>

                        <button
                            type="button"
                            role="tab"
                            aria-selected={activeTab === 'favorites'}
                            className={`library-tab-btn ${activeTab === 'favorites' ? 'active' : ''}`}
                            onClick={() => setActiveTab('favorites')}
                        >
                            <span>Favorites</span>
                            <span className="library-tab-badge">{favoriteIds.size}</span>
                        </button>

                        <button
                            type="button"
                            role="tab"
                            aria-selected={activeTab === 'watched'}
                            className={`library-tab-btn ${activeTab === 'watched' ? 'active' : ''}`}
                            onClick={() => setActiveTab('watched')}
                        >
                            <span>Watched</span>
                            <span className="library-tab-badge">{watchedIds.size}</span>
                        </button>
                    </div>
                </header>

                {/* Content Area */}
                {(isLoadingCards || !hasFetchedLibrary) && activeCards.length === 0 ? (
                    <div className="library-grid">
                        {Array.from({ length: Math.min(Math.max(currentCount, 6), 18) }).map((_, i) => (
                            <div key={i} className="library-skeleton-card" />
                        ))}
                    </div>
                ) : activeCards.length > 0 ? (
                    <div className="library-grid">
                        {activeCards.map((card) => (
                            <ContentCard
                                key={`${card.media_type}-${card.id}`}
                                item={card}
                                showTitle
                                size="medium"
                            />
                        ))}
                    </div>
                ) : (
                    <div className="library-empty">
                        <div className="library-empty-icon">
                            {activeTab === 'watchlist' ? (
                                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                    <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                                </svg>
                            ) : activeTab === 'favorites' ? (
                                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                    <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                                </svg>
                            ) : (
                                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                                    <polyline points="22 4 12 14.01 9 11.01" />
                                </svg>
                            )}
                        </div>
                        <h2 className="library-empty-title">
                            {activeTab === 'watchlist'
                                ? 'Your watchlist is empty'
                                : activeTab === 'favorites'
                                ? 'No favorites yet'
                                : 'No watched titles yet'}
                        </h2>
                        <p className="library-empty-desc">
                            {activeTab === 'watchlist'
                                ? 'Items you bookmark while exploring will appear here.'
                                : activeTab === 'favorites'
                                ? 'Movies and series you love will be gathered here.'
                                : 'Movies and full series you mark as watched will appear here.'}
                        </p>
                    </div>
                )}
            </div>
        </div>
    );
};
