import { create } from 'zustand';
import {
    delulu,
    type AddonType,
    type CatalogItemStatus,
    type InstalledAddonItem,
    type AddonApiKeyVerifyResponse,
    type AddonUpdateInfo,
    type AddonUpdatesCheckResponse,
} from '@delulu/shell';

const PAGE_LIMIT = 30;

export interface AddonPaginationMeta {
    page: number;
    totalPages: number;
    total: number;
    hasMore: boolean;
}

export interface AddonQueryParams {
    addonType?: AddonType;
    q?: string;
    page?: number;
    limit?: number;
}

const DEFAULT_META: AddonPaginationMeta = {
    page: 1,
    totalPages: 1,
    total: 0,
    hasMore: false,
};

function extractErrorMessage(err: unknown, fallback: string): string {
    if (typeof err === 'string' && err.trim()) return err;
    if (err instanceof Error && err.message.trim()) return err.message;
    return fallback;
}

function updateItemByUid<T extends { uid?: string }>(
    list: T[],
    uid: string,
    updater: (item: T) => T,
): T[] {
    return list.map((item) => (item.uid === uid ? updater(item) : item));
}

export interface AddonStore {
    installedAddons: InstalledAddonItem[];
    installedItems: InstalledAddonItem[];
    installedMeta: AddonPaginationMeta;
    catalog: CatalogItemStatus[];
    catalogMeta: AddonPaginationMeta;
    isLoadingInstalled: boolean;
    isLoadingCatalog: boolean;
    isCheckingUpdates: boolean;
    isOperating: boolean;
    error: string | null;
    isInitialized: boolean;

    // Computed / Capability Selectors
    hasMetaAddon: () => boolean;
    hasStreamAddon: () => boolean;
    hasSubtitleAddon: () => boolean;
    getAddonByUid: (uid: string) => InstalledAddonItem | undefined;

    // Core Actions
    catalogSources: string[];
    fetchInstalledAddons: (params?: AddonQueryParams) => Promise<InstalledAddonItem[]>;
    fetchCatalog: (params?: AddonQueryParams) => Promise<CatalogItemStatus[]>;
    refreshCatalog: (params?: AddonQueryParams) => Promise<void>;
    fetchCatalogSources: () => Promise<string[]>;
    addCatalogSource: (url: string) => Promise<boolean>;
    removeCatalogSource: (url: string) => Promise<boolean>;

    // UID-Keyed Operations
    toggleAddon: (uid: string) => Promise<boolean>;
    uninstallAddon: (uid: string) => Promise<boolean>;
    customInstallAddon: (manifestUrl: string, force?: boolean) => Promise<boolean>;
    checkAddonUpdates: () => Promise<AddonUpdatesCheckResponse | null>;
    checkAddonUpdate: (uid: string) => Promise<AddonUpdateInfo | null>;
    updateAddon: (uid: string) => Promise<boolean>;

    // API Key Management
    setApiKey: (uid: string, apiKey: string) => Promise<boolean>;
    deleteApiKey: (uid: string) => Promise<boolean>;
    verifyApiKey: (uid: string, apiKey: string) => Promise<AddonApiKeyVerifyResponse>;

    clearStore: () => void;
}

export const useAddonStore = create<AddonStore>((set, get) => ({
    installedAddons: [],
    installedItems: [],
    installedMeta: DEFAULT_META,
    catalogSources: [],
    catalog: [],
    catalogMeta: DEFAULT_META,
    isLoadingInstalled: false,
    isLoadingCatalog: false,
    isCheckingUpdates: false,
    isOperating: false,
    error: null,
    isInitialized: false,

    hasMetaAddon: () => {
        return get().installedAddons.some((a) => a.is_enabled && a.has_meta_capability);
    },

    hasStreamAddon: () => {
        return get().installedAddons.some(
            (a) => a.is_enabled && (a.has_direct_stream_capability || a.has_torrent_capability),
        );
    },

    hasSubtitleAddon: () => {
        return get().installedAddons.some((a) => a.is_enabled && a.has_subtitle_capability);
    },

    getAddonByUid: (uid) => {
        return (
            get().installedItems.find((a) => a.uid === uid) ??
            get().installedAddons.find((a) => a.uid === uid)
        );
    },

    fetchInstalledAddons: async (params) => {
        set({ isLoadingInstalled: true, error: null });
        const page = Math.max(1, params?.page ?? 1);
        const limit = params?.limit ?? PAGE_LIMIT;
        const offset = (page - 1) * limit;
        const isDefaultSlice = !params?.addonType && !params?.q?.trim() && page === 1;
        try {
            const res = await delulu.core.addons.listInstalled({
                addonType: params?.addonType,
                q: params?.q,
                limit,
                offset,
            });
            const rawAddons = res.items || res.addons || [];
            const addons = rawAddons.map((a: any) => ({
                ...a,
                addon_type: a.addon_type || a.type || 'local',
            }));
            const meta: AddonPaginationMeta = {
                page: res.page ?? page,
                totalPages: Math.max(1, res.total_pages ?? 1),
                total: res.total ?? addons.length,
                hasMore: Boolean(res.has_more),
            };
            set((state) => ({
                installedItems: addons,
                installedMeta: meta,
                installedAddons: isDefaultSlice ? addons : state.installedAddons,
                isInitialized: true,
                isLoadingInstalled: false,
            }));
            return addons;
        } catch (err: any) {
            console.error('[useAddonStore] fetchInstalledAddons error:', err);
            set({ isLoadingInstalled: false, error: extractErrorMessage(err, 'Failed to list addons') });
            return [];
        }
    },

    fetchCatalog: async (params) => {
        set({ isLoadingCatalog: true, error: null });
        const page = Math.max(1, params?.page ?? 1);
        const limit = params?.limit ?? PAGE_LIMIT;
        const offset = (page - 1) * limit;
        try {
            const res = await delulu.core.catalog.get({
                addonType: params?.addonType,
                q: params?.q,
                limit,
                offset,
            });
            const rawCatalog = res.items || res.catalog || [];
            const catalog = rawCatalog.map((c: any) => ({
                ...c,
                addon_type: c.addon_type || c.type || 'local',
            }));
            const meta: AddonPaginationMeta = {
                page: res.page ?? page,
                totalPages: Math.max(1, res.total_pages ?? 1),
                total: res.total ?? catalog.length,
                hasMore: Boolean(res.has_more),
            };
            set({ catalog, catalogMeta: meta, isLoadingCatalog: false });
            return catalog;
        } catch (err: any) {
            console.error('[useAddonStore] fetchCatalog error:', err);
            set({ isLoadingCatalog: false, error: extractErrorMessage(err, 'Failed to get catalog') });
            return [];
        }
    },

    refreshCatalog: async (params) => {
        set({ isLoadingCatalog: true, error: null });
        try {
            await delulu.core.catalog.refresh();
            await Promise.all([
                get().fetchCatalog(params),
                get().fetchInstalledAddons({ page: get().installedMeta.page }),
            ]);
        } catch (err: any) {
            console.error('[useAddonStore] refreshCatalog error:', err);
            set({ isLoadingCatalog: false, error: extractErrorMessage(err, 'Failed to refresh catalog') });
        }
    },

    fetchCatalogSources: async () => {
        try {
            const res = await delulu.core.catalog.sources();
            const sources = res.sources || [];
            set({ catalogSources: sources });
            return sources;
        } catch (err: any) {
            console.error('[useAddonStore] fetchCatalogSources error:', err);
            return [];
        }
    },

    addCatalogSource: async (url) => {
        set({ isOperating: true, error: null });
        try {
            const res = await delulu.core.catalog.addSource(url);
            set({ catalogSources: res.sources || [], isOperating: false });
            await get().fetchCatalog({ page: 1 });
            return true;
        } catch (err: any) {
            console.error('[useAddonStore] addCatalogSource error:', err);
            set({ isOperating: false, error: extractErrorMessage(err, 'Failed to add catalog') });
            return false;
        }
    },

    removeCatalogSource: async (url) => {
        set({ isOperating: true, error: null });
        try {
            const res = await delulu.core.catalog.removeSource(url);
            set({ catalogSources: res.sources || [], isOperating: false });
            await get().fetchCatalog({ page: 1 });
            return true;
        } catch (err: any) {
            console.error('[useAddonStore] removeCatalogSource error:', err);
            set({ isOperating: false, error: extractErrorMessage(err, 'Failed to remove catalog') });
            return false;
        }
    },

    toggleAddon: async (uid) => {
        const { installedAddons, installedItems } = get();
        const target =
            installedItems.find((a) => a.uid === uid) ??
            installedAddons.find((a) => a.uid === uid);
        if (!target) return false;

        const previousState = target.is_enabled;
        const nextState = !previousState;

        set({
            installedAddons: updateItemByUid(installedAddons, uid, (a) => ({
                ...a,
                is_enabled: nextState,
            })),
            installedItems: updateItemByUid(installedItems, uid, (a) => ({
                ...a,
                is_enabled: nextState,
            })),
        });

        try {
            await delulu.core.addons.updateStateByUid(uid, nextState);
            return true;
        } catch (err: any) {
            console.error('[useAddonStore] toggleAddon failed, rolling back:', err);
            set({
                installedAddons: updateItemByUid(get().installedAddons, uid, (a) => ({
                    ...a,
                    is_enabled: previousState,
                })),
                installedItems: updateItemByUid(get().installedItems, uid, (a) => ({
                    ...a,
                    is_enabled: previousState,
                })),
                error: extractErrorMessage(err, 'Failed to update addon state'),
            });
            return false;
        }
    },

    uninstallAddon: async (uid) => {
        const { installedAddons, installedItems, catalog } = get();
        const previousAddons = [...installedAddons];
        const previousItems = [...installedItems];
        const previousCatalog = [...catalog];

        set({
            installedAddons: installedAddons.filter((a) => a.uid !== uid),
            installedItems: installedItems.filter((a) => a.uid !== uid),
            catalog: updateItemByUid(catalog, uid, (c) => ({
                ...c,
                is_installed: false,
                installed_version: null,
                update_available: false,
            })),
        });

        try {
            await delulu.core.addons.uninstallByUid(uid);
            return true;
        } catch (err: any) {
            console.error('[useAddonStore] uninstallAddon failed, rolling back:', err);
            set({
                installedAddons: previousAddons,
                installedItems: previousItems,
                catalog: previousCatalog,
                error: extractErrorMessage(err, 'Failed to uninstall addon'),
            });
            return false;
        }
    },

    customInstallAddon: async (manifestUrl, force = false) => {
        set({ isOperating: true, error: null });
        try {
            await delulu.core.addons.customInstall(manifestUrl, force);
            await get().fetchInstalledAddons({ page: 1 });
            set({ isOperating: false });
            return true;
        } catch (err: any) {
            console.error('[useAddonStore] customInstallAddon error:', err);
            set({ isOperating: false, error: extractErrorMessage(err, 'Failed to install addon') });
            return false;
        }
    },

    checkAddonUpdates: async () => {
        set({ isCheckingUpdates: true, error: null });
        try {
            const res = await delulu.core.addons.checkUpdates();
            const updatesByUid = new Map((res.updates || []).map((u) => [u.uid, u]));
            const applyUpdates = (list: InstalledAddonItem[]) =>
                list.map((a) => {
                    const hit = updatesByUid.get(a.uid);
                    return hit
                        ? {
                              ...a,
                              available_version: hit.available_version,
                              update_available: hit.update_available,
                          }
                        : { ...a, available_version: null, update_available: false };
                });
            set((state) => ({
                installedAddons: applyUpdates(state.installedAddons),
                installedItems: applyUpdates(state.installedItems),
                isCheckingUpdates: false,
            }));
            return res;
        } catch (err: any) {
            console.error('[useAddonStore] checkAddonUpdates error:', err);
            set({
                isCheckingUpdates: false,
                error: extractErrorMessage(err, 'Failed to check addon updates'),
            });
            return null;
        }
    },

    checkAddonUpdate: async (uid) => {
        set({ error: null });
        try {
            const info = await delulu.core.addons.checkUpdateByUid(uid);
            const patch = (a: InstalledAddonItem) => ({
                ...a,
                available_version: info.available_version ?? null,
                update_available: info.update_available,
            });
            set((state) => ({
                installedAddons: updateItemByUid(state.installedAddons, uid, patch),
                installedItems: updateItemByUid(state.installedItems, uid, patch),
            }));
            return info;
        } catch (err: any) {
            console.error('[useAddonStore] checkAddonUpdate error:', err);
            set({ error: extractErrorMessage(err, 'Failed to check addon update') });
            return null;
        }
    },

    updateAddon: async (uid) => {
        set({ isOperating: true, error: null });
        try {
            await delulu.core.addons.updateByUid(uid);
            const curPage = get().installedMeta.page;
            await get().fetchInstalledAddons({ page: curPage });
            if (curPage !== 1) {
                await get().fetchInstalledAddons({ page: 1 });
            }
            set({ isOperating: false });
            return true;
        } catch (err: any) {
            console.error('[useAddonStore] updateAddon error:', err);
            set({ isOperating: false, error: extractErrorMessage(err, 'Failed to update addon') });
            return false;
        }
    },

    setApiKey: async (uid, apiKey) => {
        try {
            await delulu.core.addons.setApiKeyByUid(uid, apiKey);
            const patch = (a: InstalledAddonItem) => ({
                ...a,
                is_authorized: true,
                api_key_status: 'valid' as const,
            });
            set((state) => ({
                error: null,
                installedAddons: updateItemByUid(state.installedAddons, uid, patch),
                installedItems: updateItemByUid(state.installedItems, uid, patch),
            }));
            return true;
        } catch (err: any) {
            console.error('[useAddonStore] setApiKey error:', err);
            set({ error: extractErrorMessage(err, 'Failed to set API key') });
            return false;
        }
    },

    deleteApiKey: async (uid) => {
        try {
            await delulu.core.addons.deleteApiKeyByUid(uid);
            const patch = (a: InstalledAddonItem) => ({
                ...a,
                is_authorized: false,
                api_key_status: null,
            });
            set((state) => ({
                installedAddons: updateItemByUid(state.installedAddons, uid, patch),
                installedItems: updateItemByUid(state.installedItems, uid, patch),
            }));
            return true;
        } catch (err: any) {
            console.error('[useAddonStore] deleteApiKey error:', err);
            set({ error: extractErrorMessage(err, 'Failed to delete API key') });
            return false;
        }
    },

    verifyApiKey: async (uid, apiKey) => {
        try {
            return await delulu.core.addons.verifyApiKeyByUid(uid, apiKey);
        } catch (err: any) {
            console.error('[useAddonStore] verifyApiKey error:', err);
            return { ok: false, valid: false, message: extractErrorMessage(err, 'Failed to verify API key') };
        }
    },

    clearStore: () => {
        set({
            installedAddons: [],
            installedItems: [],
            installedMeta: DEFAULT_META,
            catalog: [],
            catalogMeta: DEFAULT_META,
            catalogSources: [],
            isLoadingInstalled: false,
            isLoadingCatalog: false,
            isCheckingUpdates: false,
            isOperating: false,
            error: null,
            isInitialized: false,
        });
    },
}));

