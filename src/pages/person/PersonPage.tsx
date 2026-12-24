import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { engineApi, type PersonCreditItem, type PersonPayload } from '@delulu/shell';
import { BackButton } from '../../common_comps/buttons';
import { CreditCard } from './components/CreditCard';
import { PersonHeader } from './components/PersonHeader';
import { PersonSkeleton } from './components/PersonSkeleton';
import './PersonPage.css';

type WorkFilter = 'all' | 'movie' | 'tv' | 'crew';

const WORK_BATCH_SIZE = 24;
const personMemoryCache = new Map<number, PersonPayload>();

export const PersonPage: React.FC = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const numericId = id ? parseInt(id, 10) : NaN;
    const cached = !Number.isNaN(numericId) ? personMemoryCache.get(numericId) : undefined;

    const [person, setPerson] = useState<PersonPayload | null>(cached ?? null);
    const [isLoading, setIsLoading] = useState<boolean>(!cached);
    const [error, setError] = useState<string | null>(null);
    const [activeFilter, setActiveFilter] = useState<WorkFilter>('all');
    const [visibleCount, setVisibleCount] = useState<number>(WORK_BATCH_SIZE);
    const loadMoreRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        window.scrollTo(0, 0);
        setActiveFilter('all');
        setVisibleCount(WORK_BATCH_SIZE);

        if (Number.isNaN(numericId)) {
            setError('Invalid person identifier.');
            setIsLoading(false);
            return;
        }

        const hit = personMemoryCache.get(numericId);
        if (hit) {
            setPerson(hit);
            setIsLoading(false);
        } else {
            setPerson(null);
            setIsLoading(true);
        }
        setError(null);

        let cancelled = false;
        engineApi
            .getPersonFeed(numericId)
            .then((res) => {
                if (cancelled) return;
                personMemoryCache.set(numericId, res);
                setPerson(res);
            })
            .catch((err) => {
                if (cancelled) return;
                if (!personMemoryCache.has(numericId)) {
                    setError(typeof err === 'string' ? err : 'Failed to load person details.');
                }
            })
            .finally(() => {
                if (!cancelled) setIsLoading(false);
            });

        return () => {
            cancelled = true;
        };
    }, [numericId]);

    useEffect(() => {
        setVisibleCount(WORK_BATCH_SIZE);
    }, [activeFilter]);

    const filterTabs = useMemo(() => {
        if (!person) return [];
        const credits = person.credits;
        const hasMovies = credits.some((c) => c.media_type === 'movie');
        const hasTv = credits.some((c) => c.media_type === 'tv');
        const hasCrew = credits.some((c) => Boolean(c.job));

        const tabs: Array<{ key: WorkFilter; label: string }> = [{ key: 'all', label: 'All' }];
        if (hasMovies) tabs.push({ key: 'movie', label: 'Movies' });
        if (hasTv) tabs.push({ key: 'tv', label: 'TV Shows' });
        if (hasCrew) tabs.push({ key: 'crew', label: 'As Crew' });
        return tabs;
    }, [person]);

    const filteredWorks: PersonCreditItem[] = useMemo(() => {
        if (!person) return [];
        switch (activeFilter) {
            case 'movie':
                return person.credits.filter((c) => c.media_type === 'movie');
            case 'tv':
                return person.credits.filter((c) => c.media_type === 'tv');
            case 'crew':
                return person.credits.filter((c) => Boolean(c.job));
            default:
                return person.credits;
        }
    }, [person, activeFilter]);

    const visibleWorks = useMemo(
        () => filteredWorks.slice(0, visibleCount),
        [filteredWorks, visibleCount],
    );

    useEffect(() => {
        const sentinel = loadMoreRef.current;
        if (!sentinel || visibleCount >= filteredWorks.length) return;

        const observer = new IntersectionObserver(
            (entries) => {
                if (entries[0]?.isIntersecting) {
                    setVisibleCount((prev) => Math.min(prev + WORK_BATCH_SIZE, filteredWorks.length));
                }
            },
            { rootMargin: '400px 0px' },
        );
        observer.observe(sentinel);
        return () => observer.disconnect();
    }, [visibleCount, filteredWorks.length]);

    return (
        <div className="person-page">
            <BackButton onClick={() => navigate(-1)} />

            {isLoading && !person ? (
                <PersonSkeleton />
            ) : error || !person ? (
                <div className="person-error-state">
                    <p>{error || 'Person not found.'}</p>
                    <button type="button" onClick={() => navigate(-1)}>
                        Go Back
                    </button>
                </div>
            ) : (
                <div className="person-container">
                    <PersonHeader person={person} />

                    {person.known_for.length > 0 && (
                        <section className="person-section">
                            <div className="person-section-head">
                                <h2 className="person-section-title">Known For</h2>
                            </div>
                            <div className="person-credits-grid">
                                {person.known_for.map((item) => (
                                    <CreditCard key={`kf-${item.media_type}-${item.id}`} item={item} />
                                ))}
                            </div>
                        </section>
                    )}

                    {person.credits.length > 0 && (
                        <section className="person-section">
                            <div className="person-section-head">
                                <h2 className="person-section-title">All Works</h2>
                                {filterTabs.length > 1 && (
                                    <div className="person-filter-pills" role="tablist" aria-label="Filter filmography">
                                        {filterTabs.map((tab) => (
                                            <button
                                                key={tab.key}
                                                type="button"
                                                role="tab"
                                                aria-selected={activeFilter === tab.key}
                                                className={`person-filter-pill ${activeFilter === tab.key ? 'active' : ''}`}
                                                onClick={() => setActiveFilter(tab.key)}
                                            >
                                                {tab.label}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                            <div className="person-credits-grid">
                                {visibleWorks.map((item) => (
                                    <CreditCard
                                        key={`work-${item.media_type}-${item.id}`}
                                        item={item}
                                        roleMode={activeFilter === 'crew' ? 'job' : 'auto'}
                                    />
                                ))}
                            </div>
                            {visibleCount < filteredWorks.length && (
                                <div ref={loadMoreRef} className="person-load-sentinel" aria-hidden="true" />
                            )}
                        </section>
                    )}
                </div>
            )}
        </div>
    );
};

export default PersonPage;
