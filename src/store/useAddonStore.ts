import { create } from 'zustand';
import {
    delulu,
    type AddonType,
    type CatalogItemStatus,
    type InstalledAddonItem,
    type AddonApiKeyVerifyResponse,
} from '@delulu/shell';

export interface AddonStore {
    installedAddons: InstalledAddonItem[];
    catalog: CatalogItemStatus[];
    isLoadingInstalled: boolean;
    isLoadingCatalog: boolean;
    isOperating: boolean;
    error: string | null;
    isInitialized: boolean;

    // Computed / Capability Selectors
    hasMetaAddon: () => boolean;
    hasStreamAddon: () => boolean;
    hasSubtitleAddon: () => boolean;
    getAddonById: (addonType: AddonType, addonId: string) => InstalledAddonItem | undefined;

    // Core Actions
    catalogSources: string[];
    fetchInstalledAddons: (force?: boolean) => Promise<InstalledAddonItem[]>;
    fetchCatalog: (addonType?: AddonType, force?: boolean) => Promise<CatalogItemStatus[]>;
    refreshCatalog: () => Promise<void>;
    fetchCatalogSources: () => Promise<string[]>;
    addCatalogSource: (url: string) => Promise<boolean>;
    removeCatalogSource: (url: string) => Promise<boolean>;

    // 0ms Optimistic Operations with Safe Rollback
    toggleAddon: (addonType: AddonType, addonId: string) => Promise<boolean>;
    uninstallAddon: (addonType: AddonType, addonId: string) => Promise<boolean>;
    installAddon: (addonType: AddonType, addonId: string) => Promise<boolean>;
    customInstallAddon: (manifestUrl: string, force?: boolean) => Promise<boolean>;

    // API Key Management
    setApiKey: (addonType: AddonType, addonId: string, apiKey: string) => Promise<boolean>;
    deleteApiKey: (addonType: AddonType, addonId: string) => Promise<boolean>;
    verifyApiKey: (addonType: AddonType, addonId: string, apiKey: string) => Promise<AddonApiKeyVerifyResponse>;

    clearStore: () => void;
}

export const useAddonStore = create<AddonStore>((set, get) => ({
    installedAddons: [],
    catalogSources: [],
    catalog: [],
    isLoadingInstalled: false,
    isLoadingCatalog: false,
    isOperating: false,
    error: null,
    isInitialized: false,

    hasMetaAddon: () => {
        return get().installedAddons.some((a) => a.is_enabled && a.has_meta_capability);
    },

    hasStreamAddon: () => {
        return get().installedAddons.some(
            (a) => a.is_enabled && (a.has_direct_stream_capability || a.has_torrent_capability)
        );
    },

    hasSubtitleAddon: () => {
        return get().installedAddons.some((a) => a.is_enabled && a.has_subtitle_capability);
    },

    getAddonById: (addonType, addonId) => {
        return get().installedAddons.find(
            (a) => a.addon_type === addonType && a.addon_id === addonId
        );
    },

    fetchInstalledAddons: async () => {
        set({ isLoadingInstalled: true, error: null });
        try {
            const res = await delulu.core.addons.listInstalled();
            const rawAddons = res.addons || [];
            const addons = rawAddons.map((a: any) => ({
                ...a,
                addon_type: a.addon_type || a.type || 'local',
            }));
            set({ installedAddons: addons, isInitialized: true, isLoadingInstalled: false });
            return addons;
        } catch (err: any) {
            console.error('[useAddonStore] fetchInstalledAddons error:', err);
            set({ isLoadingInstalled: false, error: err?.toString() ?? 'Failed to list addons' });
            return [];
        }
    },

    fetchCatalog: async (addonType) => {
        set({ isLoadingCatalog: true, error: null });
        try {
            const res = await delulu.core.catalog.get(addonType);
            const rawCatalog = res.catalog || [];
            const catalog = rawCatalog.map((c: any) => ({
                ...c,
                addon_type: c.addon_type || c.type || 'local',
            }));
            set({ catalog, isLoadingCatalog: false });
            return catalog;
        } catch (err: any) {
            console.error('[useAddonStore] fetchCatalog error:', err);
            set({ isLoadingCatalog: false, error: err?.toString() ?? 'Failed to get catalog' });
            return [];
        }
    },

    refreshCatalog: async () => {
        set({ isLoadingCatalog: true, error: null });
        try {
            await delulu.core.catalog.refresh();
            await get().fetchCatalog();
        } catch (err: any) {
            console.error('[useAddonStore] refreshCatalog error:', err);
            set({ isLoadingCatalog: false, error: err?.toString() ?? 'Failed to refresh catalog' });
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
            await get().fetchCatalog();
            return true;
        } catch (err: any) {
            console.error('[useAddonStore] addCatalogSource error:', err);
            set({ isOperating: false, error: err?.toString() ?? 'Failed to add catalog' });
            return false;
        }
    },

    removeCatalogSource: async (url) => {
        set({ isOperating: true, error: null });
        try {
            const res = await delulu.core.catalog.removeSource(url);
            set({ catalogSources: res.sources || [], isOperating: false });
            await get().fetchCatalog();
            return true;
        } catch (err: any) {
            console.error('[useAddonStore] removeCatalogSource error:', err);
            set({ isOperating: false, error: err?.toString() ?? 'Failed to remove catalog' });
            return false;
        }
    },

    toggleAddon: async (addonType, addonId) => {
        const { installedAddons } = get();
        const target = installedAddons.find((a) => a.addon_type === addonType && a.addon_id === addonId);
        if (!target) return false;

        const previousState = target.is_enabled;
        const nextState = !previousState;

        // 1. Optimistic local state update
        set({
            installedAddons: installedAddons.map((a) =>
                a.addon_type === addonType && a.addon_id === addonId
                    ? { ...a, is_enabled: nextState }
                    : a
            ),
        });

        // 2. Persist to Delulu Core
        try {
            await delulu.core.addons.updateState(addonType, addonId, nextState);
            return true;
        } catch (err: any) {
            console.error('[useAddonStore] toggleAddon failed, rolling back:', err);
            // 3. Rollback on failure
            set({
                installedAddons: installedAddons.map((a) =>
                    a.addon_type === addonType && a.addon_id === addonId
                        ? { ...a, is_enabled: previousState }
                        : a
                ),
                error: err?.toString() ?? 'Failed to update addon state',
            });
            return false;
        }
    },

    uninstallAddon: async (addonType, addonId) => {
        const { installedAddons, catalog } = get();
        const previousAddons = [...installedAddons];

        // 1. Optimistic local removal
        set({
            installedAddons: installedAddons.filter(
                (a) => !(a.addon_type === addonType && a.addon_id === addonId)
            ),
            catalog: catalog.map((c) =>
                c.addon_type === addonType && c.id === addonId
                    ? { ...c, is_installed: false, installed_version: null, update_available: false }
                    : c
            ),
        });

        // 2. Persist to Delulu Core
        try {
            await delulu.core.addons.uninstall(addonType, addonId);
            return true;
        } catch (err: any) {
            console.error('[useAddonStore] uninstallAddon failed, rolling back:', err);
            // 3. Rollback on failure
            set({
                installedAddons: previousAddons,
                error: err?.toString() ?? 'Failed to uninstall addon',
            });
            return false;
        }
    },

    installAddon: async (addonType, addonId) => {
        set({ isOperating: true, error: null });
        try {
            await delulu.core.addons.install(addonType, addonId);
            await get().fetchInstalledAddons();
            await get().fetchCatalog();
            set({ isOperating: false });
            return true;
        } catch (err: any) {
            console.error('[useAddonStore] installAddon error:', err);
            set({ isOperating: false, error: err?.toString() ?? 'Failed to install addon' });
            return false;
        }
    },

    customInstallAddon: async (manifestUrl, force = false) => {
        set({ isOperating: true, error: null });
        try {
            await delulu.core.addons.customInstall(manifestUrl, force);
            await get().fetchInstalledAddons();
            set({ isOperating: false });
            return true;
        } catch (err: any) {
            console.error('[useAddonStore] customInstallAddon error:', err);
            set({ isOperating: false, error: err?.toString() ?? 'Failed to custom install addon' });
            return false;
        }
    },

    setApiKey: async (addonType, addonId, apiKey) => {
        try {
            await delulu.core.addons.setApiKey(addonType, addonId, apiKey);
            set({
                error: null,
                installedAddons: get().installedAddons.map((a) =>
                    a.addon_type === addonType && a.addon_id === addonId
                        ? { ...a, is_authorized: true, api_key_status: 'valid' }
                        : a
                ),
            });
            return true;
        } catch (err: any) {
            console.error('[useAddonStore] setApiKey error:', err);
            set({ error: err?.toString() ?? 'Failed to set API key' });
            return false;
        }
    },

    deleteApiKey: async (addonType, addonId) => {
        try {
            await delulu.core.addons.deleteApiKey(addonType, addonId);
            set({
                installedAddons: get().installedAddons.map((a) =>
                    a.addon_type === addonType && a.addon_id === addonId
                        ? { ...a, is_authorized: false, api_key_status: null }
                        : a
                ),
            });
            return true;
        } catch (err: any) {
            console.error('[useAddonStore] deleteApiKey error:', err);
            set({ error: err?.toString() ?? 'Failed to delete API key' });
            return false;
        }
    },

    verifyApiKey: async (addonType, addonId, apiKey) => {
        try {
            return await delulu.core.addons.verifyApiKey(addonType, addonId, apiKey);
        } catch (err: any) {
            console.error('[useAddonStore] verifyApiKey error:', err);
            return { ok: false, valid: false, message: err?.toString() ?? 'Failed to verify API key' };
        }
    },

    clearStore: () => {
        set({
            installedAddons: [],
            catalog: [],
            catalogSources: [],
            isLoadingInstalled: false,
            isLoadingCatalog: false,
            isOperating: false,
            error: null,
            isInitialized: false,
        });
    },
}));

