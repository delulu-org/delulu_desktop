import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
    RefreshCw,
    Search,
    X,
    AlertCircle,
    Check,
    PlusCircle,
    Package,
    CheckCircle2,
    Globe,
    Trash2,
    ChevronLeft,
    ChevronRight,
} from 'lucide-react';
import type { AddonType } from '@delulu/shell';
import { useAddonStore } from '../../store/useAddonStore';
import { AddonCard, type UnifiedAddon } from './AddonCard';
import { AddonNavIcon } from '../../components/nav/common';
import { showToast } from '../../components/toast';
import './AddonsPage.css';

export type AddonsTabId = 'catalog' | 'installed' | 'add';
export type AddonTypeFilter = 'all' | 'local' | 'http' | 'js' | 'stremio';

interface TabItem {
    id: AddonsTabId;
    label: string;
    icon: React.ReactNode;
}

function buildPageRange(current: number, total: number): Array<number | 'ellipsis'> {
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
    if (current <= 4) return [1, 2, 3, 4, 5, 'ellipsis', total];
    if (current >= total - 3) return [1, 'ellipsis', total - 4, total - 3, total - 2, total - 1, total];
    return [1, 'ellipsis', current - 1, current, current + 1, 'ellipsis', total];
}

function PaginationBar({
    page,
    totalPages,
    onPageChange,
}: {
    page: number;
    totalPages: number;
    onPageChange: (nextPage: number) => void;
}) {
    if (totalPages <= 1) return null;
    const pages = buildPageRange(page, totalPages);
    return (
        <nav className="addons-pagination" aria-label="Pagination">
            <button
                type="button"
                className="addons-page-nav"
                disabled={page <= 1}
                onClick={() => onPageChange(page - 1)}
            >
                <ChevronLeft size={14} />
                <span>Previous</span>
            </button>
            {pages.map((entry, idx) =>
                entry === 'ellipsis' ? (
                    <span key={`e-${idx}`} className="addons-page-ellipsis">
                        ...
                    </span>
                ) : (
                    <button
                        key={entry}
                        type="button"
                        className={`addons-page-num ${entry === page ? 'active' : ''}`}
                        onClick={() => onPageChange(entry)}
                        aria-current={entry === page ? 'page' : undefined}
                    >
                        {entry}
                    </button>
                ),
            )}
            <button
                type="button"
                className="addons-page-nav"
                disabled={page >= totalPages}
                onClick={() => onPageChange(page + 1)}
            >
                <span>Next</span>
                <ChevronRight size={14} />
            </button>
        </nav>
    );
}

export default function AddonsPage() {
    const [searchParams, setSearchParams] = useSearchParams();
    const {
        installedAddons,
        installedItems,
        installedMeta,
        catalog,
        catalogMeta,
        catalogSources,
        isLoadingInstalled,
        isLoadingCatalog,
        isCheckingUpdates,
        error,
        fetchInstalledAddons,
        fetchCatalog,
        fetchCatalogSources,
        addCatalogSource,
        removeCatalogSource,
        refreshCatalog,
        customInstallAddon,
        checkAddonUpdates,
    } = useAddonStore();

    const [activeTab, setActiveTab] = useState<AddonsTabId>('catalog');
    const [typeFilter, setTypeFilter] = useState<AddonTypeFilter>('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [debouncedQuery, setDebouncedQuery] = useState('');
    const [catalogPage, setCatalogPage] = useState(1);
    const [installedPage, setInstalledPage] = useState(1);
    const [isCatalogModalOpen, setIsCatalogModalOpen] = useState(false);
    const [catalogUrlInput, setCatalogUrlInput] = useState('');
    const [isAddingCatalog, setIsAddingCatalog] = useState(false);
    const [removingSourceUrl, setRemovingSourceUrl] = useState<string | null>(null);
    const [customUrl, setCustomUrl] = useState('');
    const [isInstallingCustom, setIsInstallingCustom] = useState(false);
    const [customFeedback, setCustomFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
    const [isRefreshing, setIsRefreshing] = useState(false);

    // Debounce search query and reset current page on filter/search changes
    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedQuery(searchQuery.trim());
        }, 250);
        return () => clearTimeout(timer);
    }, [searchQuery]);

    // Initial sources + installed hydration
    useEffect(() => {
        fetchCatalogSources();
        fetchInstalledAddons();
    }, [fetchCatalogSources, fetchInstalledAddons]);

    // Server-side query for active tab
    useEffect(() => {
        const q = debouncedQuery || undefined;
        if (activeTab === 'catalog') {
            const addonType =
                typeFilter === 'all' || typeFilter === 'stremio' ? undefined : (typeFilter as AddonType);
            fetchCatalog({ addonType, q, page: catalogPage });
        } else if (activeTab === 'installed') {
            const addonType = typeFilter === 'all' ? undefined : (typeFilter as AddonType);
            fetchInstalledAddons({ addonType, q, page: installedPage });
        }
    }, [activeTab, typeFilter, debouncedQuery, catalogPage, installedPage, fetchCatalog, fetchInstalledAddons]);

    useEffect(() => {
        const installUrl = searchParams.get('install');
        if (!installUrl) return;
        setActiveTab('add');
        setCustomUrl(installUrl);
        setCustomFeedback(null);
        const nextParams = new URLSearchParams(searchParams);
        nextParams.delete('install');
        setSearchParams(nextParams, { replace: true });
    }, [searchParams, setSearchParams]);

    useEffect(() => {
        if (!isCatalogModalOpen) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setIsCatalogModalOpen(false);
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [isCatalogModalOpen]);

    const formatCatalogLabel = (url: string): { title: string; subtitle: string } => {
        try {
            const parsed = new URL(url);
            const parts = parsed.pathname.split('/').filter(Boolean);
            if (parsed.hostname === 'raw.githubusercontent.com' && parts.length >= 2) {
                return { title: `${parts[0]}/${parts[1]}`, subtitle: url };
            }
            return { title: parsed.hostname, subtitle: url };
        } catch {
            return { title: url, subtitle: url };
        }
    };

    const handleAddCatalogSource = async (e: React.FormEvent) => {
        e.preventDefault();
        const trimmed = catalogUrlInput.trim();
        if (!trimmed) return;
        if (catalogSources.includes(trimmed)) {
            showToast('Catalog is already added', { variant: 'default', durationMs: 2500 });
            return;
        }
        setIsAddingCatalog(true);
        const ok = await addCatalogSource(trimmed);
        setIsAddingCatalog(false);
        if (ok) {
            setCatalogUrlInput('');
            showToast('Catalog added', { variant: 'success', durationMs: 2500 });
        } else {
            const msg = useAddonStore.getState().error || 'Failed to add catalog';
            showToast(msg, { variant: 'error', durationMs: 3500 });
        }
    };

    const handleRemoveCatalogSource = async (url: string) => {
        setRemovingSourceUrl(url);
        const ok = await removeCatalogSource(url);
        setRemovingSourceUrl(null);
        if (ok) {
            showToast('Catalog removed', { variant: 'default', durationMs: 2500 });
        } else {
            const msg = useAddonStore.getState().error || 'Failed to remove catalog';
            showToast(msg, { variant: 'error', durationMs: 3500 });
        }
    };

    // Handle catalog refresh
    const handleRefresh = async () => {
        if (isRefreshing) return;
        setIsRefreshing(true);
        try {
            const addonType =
                typeFilter === 'all' || typeFilter === 'stremio' ? undefined : (typeFilter as AddonType);
            await refreshCatalog({ addonType, q: debouncedQuery || undefined, page: catalogPage });
        } finally {
            setIsRefreshing(false);
        }
    };

    // Handle independent installed addon update check
    const handleCheckAllUpdates = async () => {
        if (isCheckingUpdates) return;
        const res = await checkAddonUpdates();
        if (!res) {
            showToast(useAddonStore.getState().error || 'Failed to check addon updates', {
                variant: 'error',
                durationMs: 3500,
            });
            return;
        }
        const count = res.updates?.length ?? 0;
        showToast(
            count > 0
                ? `${count} addon update${count === 1 ? '' : 's'} available`
                : 'All installed addons are up to date',
            { variant: count > 0 ? 'success' : 'default', durationMs: 2800 },
        );
    };

    // Handle custom manifest URL installation
    const handleCustomInstall = async (e: React.FormEvent) => {
        e.preventDefault();
        const trimmed = customUrl.trim();
        if (!trimmed) return;

        setIsInstallingCustom(true);
        setCustomFeedback(null);
        try {
            const ok = await customInstallAddon(trimmed);
            if (ok) {
                showToast('Addon installed', { variant: 'success', durationMs: 2500 });
                setCustomUrl('');
                setTimeout(() => {
                    setActiveTab('installed');
                    setCustomFeedback(null);
                }, 600);
            } else {
                const msg =
                    useAddonStore.getState().error ||
                    'Installation failed. Check the manifest URL.';
                showToast(msg, { variant: 'error', durationMs: 4500 });
            }
        } catch (err: any) {
            const msg = err instanceof Error ? err.message : 'Failed to install custom addon';
            showToast(msg, { variant: 'error', durationMs: 4500 });
        } finally {
            setIsInstallingCustom(false);
        }
    };

    // ── Map Core Paginated Lists -> UnifiedAddon ────────────────────────────
    const catalogAddons = useMemo<UnifiedAddon[]>(() => {
        return catalog.map((cat) => {
            const addonType: AddonType = (cat.addon_type || cat.type || 'local') as AddonType;
            const uid = cat.uid || `${addonType}:${cat.id}:${cat.manifest_url || ''}`;
            const match = installedAddons.find((a) => a.uid === uid);
            return {
                uid,
                id: cat.id,
                name: cat.name || cat.id,
                version: match ? match.version : (cat.version || '1.0.0'),
                addon_type: addonType,
                description: cat.description || match?.description || '',
                publisher: cat.publisher,
                manifest_url: cat.manifest_url || match?.manifest_url || undefined,
                logo: cat.logo || match?.logo || undefined,
                is_installed: Boolean(match ?? cat.is_installed),
                is_enabled: match ? match.is_enabled : undefined,
                installed_version: match?.version ?? cat.installed_version,
                available_version: match?.available_version ?? null,
                update_available: Boolean(
                    match?.update_available ||
                        cat.update_available ||
                        (match && cat.version !== match.version),
                ),
                has_meta_capability: match?.has_meta_capability,
                has_direct_stream_capability: match?.has_direct_stream_capability,
                has_torrent_capability: match?.has_torrent_capability,
                has_subtitle_capability: match?.has_subtitle_capability,
                capabilities: match?.capabilities,
                api_key_required: cat.api_key_required ?? match?.api_key_required,
                api_key_page_url: cat.api_key_page_url ?? match?.api_key_page_url,
                is_authorized: match?.is_authorized,
                api_key_status: match?.api_key_status,
            };
        });
    }, [catalog, installedAddons]);

    const installedList = useMemo<UnifiedAddon[]>(() => {
        return installedItems.map((inst) => {
            const addonType: AddonType = (inst.addon_type || inst.type || 'local') as AddonType;
            return {
                uid: inst.uid || `${addonType}:${inst.addon_id}:${inst.manifest_url || ''}`,
                id: inst.addon_id,
                name: inst.name || inst.addon_id,
                version: inst.version || '1.0.0',
                addon_type: addonType,
                description: inst.description?.trim() || `Custom ${addonType.toUpperCase()} Addon`,
                manifest_url: inst.manifest_url || undefined,
                logo: inst.logo || undefined,
                is_installed: true,
                is_enabled: inst.is_enabled,
                installed_version: inst.version,
                available_version: inst.available_version ?? null,
                update_available: Boolean(inst.update_available),
                has_meta_capability: inst.has_meta_capability,
                has_direct_stream_capability: inst.has_direct_stream_capability,
                has_torrent_capability: inst.has_torrent_capability,
                has_subtitle_capability: inst.has_subtitle_capability,
                capabilities: inst.capabilities,
                api_key_required: inst.api_key_required,
                api_key_page_url: inst.api_key_page_url,
                is_authorized: inst.is_authorized,
                api_key_status: inst.api_key_status,
            };
        });
    }, [installedItems]);

    const hasInstalledStremio = useMemo(
        () =>
            installedAddons.some((a) => a.addon_type === 'stremio') ||
            installedItems.some((a) => a.addon_type === 'stremio'),
        [installedAddons, installedItems],
    );

    useEffect(() => {
        if (typeFilter === 'stremio' && (activeTab !== 'installed' || !hasInstalledStremio)) {
            setTypeFilter('all');
        }
    }, [typeFilter, activeTab, hasInstalledStremio]);

    const installedCount = installedMeta.total || installedAddons.length;
    const isInitialLoading =
        (isLoadingCatalog || isLoadingInstalled) && catalogAddons.length === 0 && installedList.length === 0;

    const TABS: TabItem[] = [
        {
            id: 'catalog',
            label: 'Catalog',
            icon: <Package size={16} />,
        },
        {
            id: 'installed',
            label: 'Installed',
            icon: <CheckCircle2 size={16} />,
        },
        {
            id: 'add',
            label: 'Add External',
            icon: <PlusCircle size={16} />,
        },
    ];

    return (
        <div className="addons-page">
            <div className="addons-layout">
                {/* ── Left Sidebar Sub-tabs (Settings-style) ── */}
                <aside className="addons-sidebar">
                    <nav className="addons-nav-list" aria-label="Addons navigation">
                        {TABS.map((tab) => {
                            const isActive = activeTab === tab.id;
                            return (
                                <button
                                    key={tab.id}
                                    type="button"
                                    className={`addons-tab-btn ${isActive ? 'active' : ''}`}
                                    onClick={() => {
                                        if (tab.id === 'catalog' && typeFilter === 'stremio') {
                                            setTypeFilter('all');
                                        }
                                        setActiveTab(tab.id);
                                    }}
                                >
                                    <span>{tab.label}</span>
                                    {tab.id === 'installed' && installedCount > 0 && (
                                        <span className="addons-tab-count">
                                            {installedCount}
                                        </span>
                                    )}
                                    {tab.id === 'catalog' && catalogMeta.total > 0 && (
                                        <span className="addons-tab-count">
                                            {catalogMeta.total}
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </nav>

                    {/* Bottom Sidebar Actions */}
                    <div className="addons-sidebar-footer">
                        {activeTab === 'installed' ? (
                            <button
                                type="button"
                                className="addons-footer-btn"
                                onClick={handleCheckAllUpdates}
                                disabled={isCheckingUpdates}
                            >
                                <RefreshCw size={13} className={isCheckingUpdates ? 'spin-animation' : ''} />
                                {isCheckingUpdates ? 'Checking...' : 'Check for updates'}
                            </button>
                        ) : (
                            <button
                                type="button"
                                className="addons-footer-btn"
                                onClick={handleRefresh}
                                disabled={isRefreshing}
                            >
                                <RefreshCw size={13} className={isRefreshing ? 'spin-animation' : ''} />
                                {isRefreshing ? 'Refreshing...' : 'Refresh Catalog'}
                            </button>
                        )}
                    </div>
                </aside>

                {/* ── Right Content Area ── */}
                <main className="addons-content-wrapper">
                    <div className="addons-content-column">
                        {/* ── TAB 1: CATALOG ── */}
                        {activeTab === 'catalog' && (
                            <>
                                <div className="addons-section-header">
                                    {/* Left: Search Box */}
                                    <div className="addons-search-box">
                                        <Search size={14} className="addons-search-icon" />
                                        <input
                                            type="text"
                                            className="addons-search-input"
                                            placeholder="Search catalog..."
                                            value={searchQuery}
                                            onChange={(e) => {
                                                setSearchQuery(e.target.value);
                                                setCatalogPage(1);
                                            }}
                                        />
                                        {searchQuery && (
                                            <button
                                                type="button"
                                                className="addons-search-clear-btn"
                                                onClick={() => {
                                                    setSearchQuery('');
                                                    setCatalogPage(1);
                                                }}
                                                aria-label="Clear search"
                                            >
                                                <X size={13} />
                                            </button>
                                        )}
                                    </div>

                                    {/* Right: Type Filter + Catalog Sources Trigger */}
                                    <div className="addons-header-actions">
                                        <div className="addons-type-filter" role="group" aria-label="Filter addons by type">
                                            {(['all', 'local', 'http', 'js'] as const).map((t) => (
                                                <button
                                                    key={t}
                                                    type="button"
                                                    className={`addons-type-filter-btn ${typeFilter === t ? 'active' : ''}`}
                                                    onClick={() => {
                                                        setTypeFilter(t);
                                                        setCatalogPage(1);
                                                    }}
                                                >
                                                    {t === 'all' ? 'All' : t.toUpperCase()}
                                                </button>
                                            ))}
                                        </div>

                                        <button
                                            type="button"
                                            className="addons-sources-btn"
                                            onClick={() => setIsCatalogModalOpen(true)}
                                            title="Manage catalog sources"
                                        >
                                            <Globe size={14} />
                                            <span>Catalogs</span>
                                            {catalogSources.length > 0 && (
                                                <span className="addons-sources-count">{catalogSources.length}</span>
                                            )}
                                        </button>
                                    </div>
                                </div>

                                <div className="addons-list">
                                    {isInitialLoading ? (
                                        <div className="addons-loading-state">
                                            <RefreshCw size={16} className="spin-animation" />
                                            <span>Loading catalog...</span>
                                        </div>
                                    ) : catalogAddons.length > 0 ? (
                                        <>
                                            {catalogAddons.map((addon) => (
                                                <AddonCard
                                                    key={addon.uid}
                                                    addon={addon}
                                                    mode="catalog"
                                                />
                                            ))}
                                            <PaginationBar
                                                page={catalogMeta.page}
                                                totalPages={catalogMeta.totalPages}
                                                onPageChange={setCatalogPage}
                                            />
                                        </>
                                    ) : (
                                        <div className="addons-empty-state">
                                            <AddonNavIcon size={38} className="addons-empty-icon" />
                                            <span>
                                                {error
                                                    ? error
                                                    : catalogSources.length === 0
                                                    ? 'No catalog sources added yet. Add an HTTPS catalog.json URL to browse addons.'
                                                    : searchQuery
                                                    ? `No addons found matching "${searchQuery}"`
                                                    : typeFilter !== 'all'
                                                    ? `No ${typeFilter.toUpperCase()} addons available in catalog.`
                                                    : 'No addons found in catalog.'}
                                            </span>
                                            {catalogSources.length === 0 ? (
                                                <button
                                                    type="button"
                                                    className="addons-empty-action-btn"
                                                    onClick={() => setIsCatalogModalOpen(true)}
                                                >
                                                    Add Catalog
                                                </button>
                                            ) : searchQuery && (
                                                <button
                                                    type="button"
                                                    className="addons-empty-action-btn"
                                                    onClick={() => {
                                                        setSearchQuery('');
                                                        setCatalogPage(1);
                                                    }}
                                                >
                                                    Clear search
                                                </button>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </>
                        )}

                        {/* ── TAB 2: INSTALLED ── */}
                        {activeTab === 'installed' && (
                            <>
                                <div className="addons-section-header">
                                    {/* Left: Search Box */}
                                    <div className="addons-search-box">
                                        <Search size={14} className="addons-search-icon" />
                                        <input
                                            type="text"
                                            className="addons-search-input"
                                            placeholder="Search installed..."
                                            value={searchQuery}
                                            onChange={(e) => {
                                                setSearchQuery(e.target.value);
                                                setInstalledPage(1);
                                            }}
                                        />
                                        {searchQuery && (
                                            <button
                                                type="button"
                                                className="addons-search-clear-btn"
                                                onClick={() => {
                                                    setSearchQuery('');
                                                    setInstalledPage(1);
                                                }}
                                                aria-label="Clear search"
                                            >
                                                <X size={13} />
                                            </button>
                                        )}
                                    </div>

                                    {/* Right: Type Filter (All / Local / HTTP / JS / conditional Stremio) */}
                                    <div className="addons-type-filter" role="group" aria-label="Filter addons by type">
                                        {([
                                            'all',
                                            'local',
                                            'http',
                                            'js',
                                            ...(hasInstalledStremio ? (['stremio'] as const) : []),
                                        ] as const).map((t) => (
                                            <button
                                                key={t}
                                                type="button"
                                                className={`addons-type-filter-btn ${typeFilter === t ? 'active' : ''}`}
                                                onClick={() => {
                                                    setTypeFilter(t);
                                                    setInstalledPage(1);
                                                }}
                                            >
                                                {t === 'all' ? 'All' : t.toUpperCase()}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="addons-list">
                                    {installedList.length > 0 ? (
                                        <>
                                            {installedList.map((addon) => (
                                                <AddonCard
                                                    key={addon.uid}
                                                    addon={addon}
                                                    mode="installed"
                                                />
                                            ))}
                                            <PaginationBar
                                                page={installedMeta.page}
                                                totalPages={installedMeta.totalPages}
                                                onPageChange={setInstalledPage}
                                            />
                                        </>
                                    ) : (
                                        <div className="addons-empty-state">
                                            <AddonNavIcon size={38} className="addons-empty-icon" />
                                            <span>
                                                {searchQuery
                                                    ? `No installed addons matching "${searchQuery}"`
                                                    : typeFilter !== 'all'
                                                    ? `No installed ${typeFilter.toUpperCase()} addons.`
                                                    : 'No addons installed yet.'}
                                            </span>
                                            {searchQuery ? (
                                                <button
                                                    type="button"
                                                    className="addons-empty-action-btn"
                                                    onClick={() => {
                                                        setSearchQuery('');
                                                        setInstalledPage(1);
                                                    }}
                                                >
                                                    Clear search
                                                </button>
                                            ) : typeFilter === 'all' && (
                                                <button
                                                    type="button"
                                                    className="addons-empty-action-btn"
                                                    onClick={() => setActiveTab('catalog')}
                                                >
                                                    Browse Catalog
                                                </button>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </>
                        )}

                        {/* ── TAB 3: ADD ADDONS (Ultra-minimal Centered) ── */}
                        {activeTab === 'add' && (
                            <div className="addons-add-minimal">
                                <form onSubmit={handleCustomInstall} className="addons-add-form">
                                    <div className="addons-add-input-row">
                                        <input
                                            type="url"
                                            autoComplete="off"
                                            spellCheck={false}
                                            className="addons-add-input"
                                            placeholder="https://example.com/manifest.json"
                                            value={customUrl}
                                            onChange={(e) => setCustomUrl(e.target.value)}
                                            disabled={isInstallingCustom}
                                            autoFocus
                                            required
                                        />
                                        <button
                                            type="submit"
                                            className="addons-add-btn-submit"
                                            disabled={isInstallingCustom || !customUrl.trim()}
                                        >
                                            {isInstallingCustom ? 'Installing...' : 'Install Addon'}
                                        </button>
                                    </div>
                                </form>

                                <p className="addons-add-disclaimer">
                                    Paste a Delulu or Stremio manifest URL. Stremio addons provide streams and
                                    subtitles only, and an addon that still needs configuration must be configured on the
                                    addon's own site first.
                                </p>

                                {customFeedback && (
                                    <div
                                        className={`addon-feedback-msg ${
                                            customFeedback.type === 'success' ? 'feedback-success' : 'feedback-error'
                                        }`}
                                    >
                                        {customFeedback.type === 'success' ? (
                                            <Check size={14} strokeWidth={2.2} />
                                        ) : (
                                            <AlertCircle size={14} strokeWidth={2.2} />
                                        )}
                                        <span>{customFeedback.text}</span>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </main>
            </div>

            {isCatalogModalOpen && (
                <div
                    className="catalog-modal-backdrop"
                    onClick={() => setIsCatalogModalOpen(false)}
                >
                    <div
                        className="catalog-modal"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="catalog-modal-title"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="catalog-modal-header">
                            <div>
                                <h2 id="catalog-modal-title" className="catalog-modal-title">
                                    Catalog Sources
                                </h2>
                                <p className="catalog-modal-subtitle">
                                    Add HTTPS catalog.json URLs to discover community addons
                                </p>
                            </div>
                            <button
                                type="button"
                                className="catalog-modal-close"
                                onClick={() => setIsCatalogModalOpen(false)}
                                aria-label="Close"
                            >
                                <X size={15} />
                            </button>
                        </div>

                        <form onSubmit={handleAddCatalogSource} className="catalog-modal-form">
                            <input
                                type="url"
                                className="catalog-modal-input"
                                placeholder="https://.../catalog.json"
                                value={catalogUrlInput}
                                onChange={(e) => setCatalogUrlInput(e.target.value)}
                                disabled={isAddingCatalog}
                                autoFocus
                            />
                            <button
                                type="submit"
                                className="catalog-modal-add-btn"
                                disabled={isAddingCatalog || !catalogUrlInput.trim()}
                            >
                                {isAddingCatalog ? 'Adding...' : 'Add'}
                            </button>
                        </form>

                        <div className="catalog-modal-list">
                            {catalogSources.length === 0 ? (
                                <div className="catalog-modal-empty">
                                    No catalog sources installed yet.
                                </div>
                            ) : (
                                catalogSources.map((src) => {
                                    const { title, subtitle } = formatCatalogLabel(src);
                                    const isRemoving = removingSourceUrl === src;
                                    return (
                                        <div key={src} className="catalog-source-row">
                                            <div className="catalog-source-info">
                                                <span className="catalog-source-title">{title}</span>
                                                <span className="catalog-source-url" title={subtitle}>
                                                    {subtitle}
                                                </span>
                                            </div>
                                            <button
                                                type="button"
                                                className="catalog-source-remove"
                                                onClick={() => void handleRemoveCatalogSource(src)}
                                                disabled={isRemoving}
                                                aria-label={`Remove ${title}`}
                                                title="Remove catalog"
                                            >
                                                <Trash2 size={14} />
                                            </button>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
