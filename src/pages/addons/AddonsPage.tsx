import React, { useState, useEffect, useMemo } from 'react';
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

export default function AddonsPage() {
    const {
        installedAddons,
        catalog,
        catalogSources,
        isLoadingInstalled,
        isLoadingCatalog,
        error,
        fetchInstalledAddons,
        fetchCatalog,
        fetchCatalogSources,
        addCatalogSource,
        removeCatalogSource,
        refreshCatalog,
        customInstallAddon,
    } = useAddonStore();

    const [activeTab, setActiveTab] = useState<AddonsTabId>('catalog');
    const [typeFilter, setTypeFilter] = useState<AddonTypeFilter>('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [isCatalogModalOpen, setIsCatalogModalOpen] = useState(false);
    const [catalogUrlInput, setCatalogUrlInput] = useState('');
    const [isAddingCatalog, setIsAddingCatalog] = useState(false);
    const [removingSourceUrl, setRemovingSourceUrl] = useState<string | null>(null);
    const [customUrl, setCustomUrl] = useState('');
    const [isInstallingCustom, setIsInstallingCustom] = useState(false);
    const [customFeedback, setCustomFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
    const [isRefreshing, setIsRefreshing] = useState(false);

    // Initial hydration
    useEffect(() => {
        fetchInstalledAddons();
        fetchCatalog();
        fetchCatalogSources();
    }, [fetchInstalledAddons, fetchCatalog, fetchCatalogSources]);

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
            await refreshCatalog();
        } finally {
            setIsRefreshing(false);
        }
    };

    const formatAddonError = (raw: string): string => {
        const lower = raw.toLowerCase();
        const rules: Array<[string, string]> = [
            ['signature', 'Addon signature verification failed.'],
            ['tampering detected', 'Addon checksum mismatch — bundle may be tampered.'],
            ['does not provide binaries', 'Addon does not support your platform.'],
            ['reserved for official delulu', 'Reserved official Delulu addon namespace.'],
            ['manifest contract validation', 'Invalid addon manifest format.'],
            ['failed to parse manifest', 'Could not parse addon manifest JSON.'],
            ['missing required', 'Addon manifest is missing required fields.'],
            ['ssrf', 'Blocked unsafe addon URL.'],
            ['timed out', 'Timed out fetching addon manifest.'],
            ['connection refused', 'Could not connect to addon URL.'],
        ];
        for (const [needle, shortMsg] of rules) {
            if (lower.includes(needle)) return shortMsg;
        }
        return raw.length > 110 ? `${raw.slice(0, 107)}...` : raw;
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
                const raw =
                    useAddonStore.getState().error ||
                    'Installation failed. Check the manifest URL.';
                showToast(formatAddonError(raw), { variant: 'error', durationMs: 4500 });
            }
        } catch (err: any) {
            const raw = err?.message || 'Failed to install custom addon';
            showToast(formatAddonError(raw), { variant: 'error', durationMs: 4500 });
        } finally {
            setIsInstallingCustom(false);
        }
    };

    // ── Build Catalog & Installed Addon Lists ─────────────────────────────────
    // Catalog contains official catalog entries only; externally installed addons appear here
    // only if their (addon_type, id) exists in the catalog (reflecting installed state).
    const { catalogEntries, installedEntries } = useMemo<{
        catalogEntries: UnifiedAddon[];
        installedEntries: UnifiedAddon[];
    }>(() => {
        const catalogList: UnifiedAddon[] = [];
        const installed: UnifiedAddon[] = [];
        const seenKeys = new Set<string>();

        // 1. Process Catalog Items
        for (const cat of catalog) {
            const addonType: AddonType = (cat.addon_type || cat.type || 'local') as AddonType;
            const key = `${addonType}:${cat.id}`;
            seenKeys.add(key);

            const match = installedAddons.find(
                (a) => (a.addon_type || a.type) === addonType && a.addon_id === cat.id
            );

            const entry: UnifiedAddon = {
                id: cat.id,
                name: cat.name || cat.id,
                version: match ? match.version : (cat.version || '1.0.0'),
                addon_type: addonType,
                description: cat.description || match?.description || '',
                publisher: cat.publisher,
                manifest_url: cat.manifest_url || match?.manifest_url || undefined,
                logo: cat.logo || match?.logo || undefined,
                is_installed: !!match,
                is_enabled: match ? match.is_enabled : undefined,
                installed_version: match?.version,
                update_available: cat.update_available || (match ? cat.version !== match.version : false),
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
            catalogList.push(entry);
            if (match) {
                installed.push(entry);
            }
        }

        // 2. Include Custom/External Installed Addons in the Installed list only
        for (const inst of installedAddons) {
            const addonType: AddonType = (inst.addon_type || inst.type || 'local') as AddonType;
            const key = `${addonType}:${inst.addon_id}`;
            if (!seenKeys.has(key)) {
                seenKeys.add(key);
                installed.push({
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
                    update_available: false,
                    has_meta_capability: inst.has_meta_capability,
                    has_direct_stream_capability: inst.has_direct_stream_capability,
                    has_torrent_capability: inst.has_torrent_capability,
                    has_subtitle_capability: inst.has_subtitle_capability,
                    capabilities: inst.capabilities,
                    api_key_required: inst.api_key_required,
                    api_key_page_url: inst.api_key_page_url,
                    is_authorized: inst.is_authorized,
                    api_key_status: inst.api_key_status,
                });
            }
        }

        return { catalogEntries: catalogList, installedEntries: installed };
    }, [catalog, installedAddons]);

    const filterAddons = (items: UnifiedAddon[], activeFilter: AddonTypeFilter, query: string) => {
        let list = items;
        if (activeFilter !== 'all') {
            list = list.filter((a) => (a.addon_type || '').toLowerCase() === activeFilter);
        }
        if (query.trim()) {
            const q = query.toLowerCase().trim();
            list = list.filter(
                (a) =>
                    (a.name && a.name.toLowerCase().includes(q)) ||
                    (a.description && a.description.toLowerCase().includes(q)) ||
                    (a.publisher && a.publisher.toLowerCase().includes(q)) ||
                    (a.id && a.id.toLowerCase().includes(q))
            );
        }
        return list;
    };

    const hasInstalledStremio = useMemo(
        () => installedEntries.some((a) => a.addon_type === 'stremio'),
        [installedEntries]
    );

    useEffect(() => {
        if (typeFilter === 'stremio' && (activeTab !== 'installed' || !hasInstalledStremio)) {
            setTypeFilter('all');
        }
    }, [typeFilter, activeTab, hasInstalledStremio]);

    const catalogAddons = useMemo(
        () => filterAddons(catalogEntries, typeFilter === 'stremio' ? 'all' : typeFilter, searchQuery),
        [catalogEntries, typeFilter, searchQuery]
    );

    const installedList = useMemo(
        () =>
            filterAddons(
                installedEntries,
                typeFilter === 'stremio' && !hasInstalledStremio ? 'all' : typeFilter,
                searchQuery
            ),
        [installedEntries, typeFilter, hasInstalledStremio, searchQuery]
    );

    const installedCount = installedEntries.length;
    const isInitialLoading = (isLoadingCatalog || isLoadingInstalled) && catalogEntries.length === 0 && installedEntries.length === 0;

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
                                    {tab.id === 'catalog' && catalogEntries.length > 0 && (
                                        <span className="addons-tab-count">
                                            {catalogEntries.length}
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </nav>

                    {/* Bottom Sidebar Refresh Action */}
                    <div className="addons-sidebar-footer">
                        <button
                            type="button"
                            className="addons-footer-btn"
                            onClick={handleRefresh}
                            disabled={isRefreshing}
                        >
                            <RefreshCw size={13} className={isRefreshing ? 'spin-animation' : ''} />
                            {isRefreshing ? 'Refreshing...' : 'Refresh Catalog'}
                        </button>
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
                                            onChange={(e) => setSearchQuery(e.target.value)}
                                        />
                                        {searchQuery && (
                                            <button
                                                type="button"
                                                className="addons-search-clear-btn"
                                                onClick={() => setSearchQuery('')}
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
                                                    onClick={() => setTypeFilter(t)}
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
                                        catalogAddons.map((addon) => (
                                            <AddonCard
                                                key={`${addon.addon_type}:${addon.id}`}
                                                addon={addon}
                                                mode="catalog"
                                            />
                                        ))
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
                                                    onClick={() => setSearchQuery('')}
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
                                            onChange={(e) => setSearchQuery(e.target.value)}
                                        />
                                        {searchQuery && (
                                            <button
                                                type="button"
                                                className="addons-search-clear-btn"
                                                onClick={() => setSearchQuery('')}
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
                                                onClick={() => setTypeFilter(t)}
                                            >
                                                {t === 'all' ? 'All' : t.toUpperCase()}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="addons-list">
                                    {installedList.length > 0 ? (
                                        installedList.map((addon) => (
                                            <AddonCard
                                                key={`${addon.addon_type}:${addon.id}`}
                                                addon={addon}
                                                mode="installed"
                                            />
                                        ))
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
                                                    onClick={() => setSearchQuery('')}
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
