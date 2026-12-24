import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { getCurrentWebview } from '@tauri-apps/api/webview';
import {
    delulu,
    type EngineSettings,
    type UpdateEngineSettingsPayload,
    type ProfilePreferences,
    type PreferredResolution,
    type PreferredStreamType,
    type ResolutionFallbackMode,
} from '@delulu/shell';

export type {
    PreferredResolution,
    PreferredStreamType,
    ResolutionFallbackMode,
    ProfilePreferences,
};

// ── Types ──────────────────────────────────────────────────────────────────

export type UiMode = 'top-aligned' | 'left-aligned';
export type ThemeMode = 'midnight' | 'oled' | 'pitch';
export type InterfaceZoom = number;
export type EpisodeCardBgType = 'glass' | 'solid';
export type DisplayFont = 'editorial' | 'sans';

export interface ClientSettings {
    // Interface
    uiMode: UiMode;
    themeMode: ThemeMode;
    interfaceZoom: InterfaceZoom;
    episodeCardBgType: EpisodeCardBgType;
    episodeCardBgColor: string;
    displayFont: DisplayFont;

    // Player Controls
    seekTime: string;
    shiftSeekTime: string;
    pauseWhenMinimized: boolean;
    surroundSound: boolean;

    // Advanced / Hardware
    hardwareDecoding: boolean;
    nvidiaGpuProcessing: boolean;

    // Player stream buffer (mpv cache; torrent cache/bt settings live in Core)
    playbackBuffer: string;
}

export interface SettingsState extends ClientSettings {
    // Session / Profile-Scoped Preferences (Synced to DB via delulu.core.preferences)
    preferences: ProfilePreferences;
    isLoadingPreferences: boolean;
    preferencesError: string | null;

    // Device-Local Engine Settings (Owned & defaulted by Core via /api/v1/engine/settings)
    engineSettings: EngineSettings | null;
    torrentProfileMode: 'Optimized' | 'Custom';

    // Actions
    fetchPreferences: () => Promise<void>;
    fetchEngineSettings: () => Promise<void>;
    setEngineSettingsDraft: (patch: Partial<EngineSettings>) => void;
    updateEngineSettings: (patch: UpdateEngineSettingsPayload) => Promise<boolean>;
    setTorrentProfileMode: (mode: 'Optimized' | 'Custom') => void;
    updateProfilePreference: <K extends keyof ProfilePreferences>(
        key: K,
        value: ProfilePreferences[K]
    ) => Promise<boolean>;
    updateProfilePreferences: (
        patch: Partial<ProfilePreferences>
    ) => Promise<boolean>;
    resetProfilePreferences: () => void;

    // Client/Device Actions (Immediate + Persisted in localStorage)
    setClientSetting: <K extends keyof ClientSettings>(
        key: K,
        value: ClientSettings[K]
    ) => void;
    setUiMode: (mode: UiMode) => void;
    setThemeMode: (mode: ThemeMode) => void;
    setInterfaceZoom: (zoom: InterfaceZoom) => void;
    setEpisodeCardBg: (type: EpisodeCardBgType, color?: string) => void;
}

// ── Native & DOM Application Helpers ───────────────────────────────────────

let lastAppliedZoom: InterfaceZoom | null = null;

export function applyZoom(zoom: InterfaceZoom): void {
    if (lastAppliedZoom === zoom) return;
    lastAppliedZoom = zoom;

    if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
        try {
            getCurrentWebview()
                .setZoom(zoom / 100)
                .catch((err) => {
                    console.warn('[useSettingsStore] Native webview setZoom fallback:', err);
                    const root = document.getElementById('root');
                    if (root) (root as HTMLElement).style.zoom = zoom === 100 ? '' : String(zoom / 100);
                });
        } catch (err) {
            console.warn('[useSettingsStore] Native getCurrentWebview error, fallback:', err);
            const root = document.getElementById('root');
            if (root) (root as HTMLElement).style.zoom = zoom === 100 ? '' : String(zoom / 100);
        }
    } else if (typeof document !== 'undefined') {
        const root = document.getElementById('root');
        if (root) (root as HTMLElement).style.zoom = zoom === 100 ? '' : String(zoom / 100);
    }
}

export function applyThemeCssVariables(mode: ThemeMode): void {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const isOled = mode === 'oled' || mode === 'pitch';
    root.setAttribute('data-theme', isOled ? 'oled' : 'midnight');
    if (isOled) {
        root.style.setProperty('--color-bg-primary', '#000000');
        root.style.setProperty('--color-bg-rgb', '0, 0, 0');
        root.style.setProperty('--color-bg-hero-fade', 'rgba(0, 0, 0, 0.7)');
        root.style.setProperty('--color-bg-sidebar-cutout', '#000000');
        root.style.setProperty('--color-bg-cast-edge', '#000000');
    } else {
        root.style.setProperty('--color-bg-primary', '#0a0a10');
        root.style.setProperty('--color-bg-rgb', '10, 10, 16');
        root.style.setProperty('--color-bg-hero-fade', 'rgba(10, 10, 16, 0.7)');
        root.style.setProperty('--color-bg-sidebar-cutout', '#0a0a10');
        root.style.setProperty('--color-bg-cast-edge', '#0a0a10');
    }
}

export function applyEpisodeCardCssVariables(type: EpisodeCardBgType, color: string): void {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (type === 'glass') {
        root.style.setProperty('--episode-card-bg', 'rgba(255, 255, 255, 0.06)');
        root.style.setProperty('--episode-card-hover-bg', 'rgba(255, 255, 255, 0.1)');
        root.style.setProperty('--episode-card-hover-filter', 'none');
        root.style.setProperty('--episode-card-backdrop', 'blur(10px)');
        root.style.setProperty('--episode-card-webkit-backdrop', 'blur(20px)');
        root.style.setProperty('--episode-card-border', '1px solid rgba(255, 255, 255, 0.08)');
    } else {
        const solidColor = !color || color.startsWith('rgba(255, 255, 255') ? '#181824' : color;
        root.style.setProperty('--episode-card-bg', solidColor);
        root.style.setProperty('--episode-card-hover-bg', solidColor);
        root.style.setProperty('--episode-card-hover-filter', 'brightness(1.2)');
        root.style.setProperty('--episode-card-backdrop', 'none');
        root.style.setProperty('--episode-card-webkit-backdrop', 'none');
        root.style.setProperty('--episode-card-border', '1px solid rgba(255, 255, 255, 0.12)');
    }
}

export function applyDisplayFontCssVariable(font: DisplayFont): void {
    if (typeof document === 'undefined') return;
    document.documentElement.style.setProperty(
        '--font-display',
        font === 'sans'
            ? "'Inter', 'Manrope', -apple-system, BlinkMacSystemFont, sans-serif"
            : "'Cormorant Garamond', Georgia, serif",
    );
}

// ── Defaults ───────────────────────────────────────────────────────────────

export const DEFAULT_PROFILE_PREFERENCES: ProfilePreferences = {
    preferred_audio_lang: 'original',
    preferred_sub_lang: 'eng',
    auto_load_subtitles: true,
    sub_size: '100%',
    sub_color: '#ffffff',
    sub_outline_color: 'transparent',
    show_discord_activity: true,
    preferred_resolution: '1080p',
    preferred_stream_type: 'auto',
    auto_play_source: true,
    resolution_fallback_mode: 'lower',
    dead_torrent_guard: true,
    torrent_min_seeders: 5,
    autoplay_next_episode: true,
    prefetch_next_episode: true,
    next_episode_toast: true,
};

export const DEFAULT_CLIENT_SETTINGS: ClientSettings = {
    uiMode: 'left-aligned',
    themeMode: 'midnight',
    interfaceZoom: 100,
    episodeCardBgType: 'glass',
    episodeCardBgColor: '#181824',
    displayFont: 'sans',

    seekTime: '5 seconds',
    shiftSeekTime: '10 seconds',
    pauseWhenMinimized: true,
    surroundSound: false,

    hardwareDecoding: true,
    nvidiaGpuProcessing: true,

    playbackBuffer: '256MiB',
};

const GIB = 1024 * 1024 * 1024;
const CACHE_LABEL_OPTIONS: ReadonlyArray<[string, number]> = [
    ['No cache', 0],
    ['2GiB', 2 * GIB],
    ['5GiB', 5 * GIB],
    ['10GiB', 10 * GIB],
    ['20GiB', 20 * GIB],
    ['50GiB', 50 * GIB],
    ['100GiB', 100 * GIB],
];

export function cacheLabelToBytes(label: string): number {
    const found = CACHE_LABEL_OPTIONS.find(([name]) => name === label);
    return found ? found[1] : 2 * GIB;
}

export function bytesToCacheLabel(bytes: number): string {
    if (!Number.isFinite(bytes) || bytes < 0) return '2GiB';
    if (bytes === 0) return 'No cache';
    const diskOptions = CACHE_LABEL_OPTIONS.slice(1);
    let best = diskOptions[0];
    let bestDiff = Math.abs(bytes - best[1]);
    for (const opt of diskOptions.slice(1)) {
        const diff = Math.abs(bytes - opt[1]);
        if (diff < bestDiff) {
            best = opt;
            bestDiff = diff;
        }
    }
    return best[0];
}

// ── Store Implementation ───────────────────────────────────────────────────

let inFlightFetch: Promise<void> | null = null;
let inFlightEngineFetch: Promise<void> | null = null;
let prefUpdateSeq = 0;

export const useSettingsStore = create<SettingsState>()(
    persist(
        (set, get) => ({
            ...DEFAULT_CLIENT_SETTINGS,
            preferences: DEFAULT_PROFILE_PREFERENCES,
            isLoadingPreferences: false,
            preferencesError: null,
            engineSettings: null,
            torrentProfileMode: 'Optimized',

            fetchPreferences: async () => {
                if (inFlightFetch) {
                    return inFlightFetch;
                }
                inFlightFetch = (async () => {
                    set({ isLoadingPreferences: true, preferencesError: null });
                    try {
                        const preferences = await delulu.core.preferences.get();
                        if (preferences) {
                            set({
                                preferences: { ...DEFAULT_PROFILE_PREFERENCES, ...preferences },
                                isLoadingPreferences: false,
                            });
                        } else {
                            set({ isLoadingPreferences: false });
                        }
                    } catch (err) {
                        console.warn('[useSettingsStore] fetchPreferences error:', err);
                        set({
                            preferencesError: err instanceof Error ? err.message : String(err),
                            isLoadingPreferences: false,
                        });
                    } finally {
                        inFlightFetch = null;
                    }
                })();
                return inFlightFetch;
            },

            fetchEngineSettings: async () => {
                if (inFlightEngineFetch) {
                    return inFlightEngineFetch;
                }
                inFlightEngineFetch = (async () => {
                    try {
                        const settings = await delulu.core.engineSettings.get();
                        if (settings) {
                            set({
                                engineSettings: settings,
                                torrentProfileMode: settings.isOptimized === false ? 'Custom' : 'Optimized',
                            });
                        }
                    } catch (err) {
                        console.warn('[useSettingsStore] fetchEngineSettings error:', err);
                    } finally {
                        inFlightEngineFetch = null;
                    }
                })();
                return inFlightEngineFetch;
            },

            setEngineSettingsDraft: (patch: Partial<EngineSettings>) => {
                const prev = get().engineSettings;
                if (!prev) return;
                set({ engineSettings: { ...prev, ...patch } });
            },

            setTorrentProfileMode: (mode: 'Optimized' | 'Custom') => {
                set({ torrentProfileMode: mode });
                if (mode === 'Optimized') {
                    void get().updateEngineSettings({ resetBtDefaults: true });
                }
            },

            updateEngineSettings: async (patch: UpdateEngineSettingsPayload) => {
                const prevSettings = get().engineSettings;
                const prevMode = get().torrentProfileMode;
                try {
                    const updated = await delulu.core.engineSettings.update(patch);
                    if (updated) {
                        set({
                            engineSettings: updated,
                            torrentProfileMode:
                                updated.isOptimized === false
                                    ? 'Custom'
                                    : patch.resetBtDefaults
                                      ? 'Optimized'
                                      : prevMode,
                        });
                    }
                    return true;
                } catch (err) {
                    console.error('[useSettingsStore] updateEngineSettings error:', err);
                    set({ engineSettings: prevSettings, torrentProfileMode: prevMode });
                    return false;
                }
            },

            updateProfilePreference: async <K extends keyof ProfilePreferences>(
                key: K,
                value: ProfilePreferences[K]
            ) => {
                const prevVal = get().preferences[key];
                const seq = ++prefUpdateSeq;
                set((state) => ({
                    preferences: { ...state.preferences, [key]: value },
                }));

                try {
                    const updated = await delulu.core.preferences.update({ [key]: value });
                    if (updated && seq === prefUpdateSeq) {
                        set({ preferences: { ...DEFAULT_PROFILE_PREFERENCES, ...updated } });
                    }
                    return true;
                } catch (err) {
                    console.error(`[useSettingsStore] updateProfilePreference error for ${String(key)}:`, err);
                    if (seq === prefUpdateSeq) {
                        set((state) => ({
                            preferences: { ...state.preferences, [key]: prevVal },
                        }));
                    }
                    return false;
                }
            },

            updateProfilePreferences: async (patch: Partial<ProfilePreferences>) => {
                const prev = get().preferences;
                const seq = ++prefUpdateSeq;
                const next = { ...prev, ...patch };
                set({ preferences: next });

                try {
                    const updated = await delulu.core.preferences.update(patch);
                    if (updated && seq === prefUpdateSeq) {
                        set({ preferences: { ...DEFAULT_PROFILE_PREFERENCES, ...updated } });
                    }
                    return true;
                } catch (err) {
                    console.error('[useSettingsStore] updateProfilePreferences error:', err);
                    if (seq === prefUpdateSeq) {
                        set({ preferences: prev });
                    }
                    return false;
                }
            },

            resetProfilePreferences: () => {
                set({
                    preferences: DEFAULT_PROFILE_PREFERENCES,
                    isLoadingPreferences: false,
                    preferencesError: null,
                });
            },

            setClientSetting: <K extends keyof ClientSettings>(
                key: K,
                value: ClientSettings[K]
            ) => {
                set({ [key]: value } as Pick<SettingsState, K>);
            },

            setUiMode: (uiMode: UiMode) => set({ uiMode }),

            setThemeMode: (themeMode: ThemeMode) => {
                applyThemeCssVariables(themeMode);
                set({ themeMode });
            },

            setInterfaceZoom: (interfaceZoom: InterfaceZoom) => {
                applyZoom(interfaceZoom);
                set({ interfaceZoom });
            },

            setEpisodeCardBg: (type: EpisodeCardBgType, color?: string) => {
                const fallbackColor = get().episodeCardBgColor || '#181824';
                const newColor = color ?? fallbackColor;
                applyEpisodeCardCssVariables(type, newColor);
                set({ episodeCardBgType: type, episodeCardBgColor: newColor });
            },
        }),
        {
            name: 'delulu_settings',
            partialize: (state) => ({
                // Interface
                uiMode: state.uiMode,
                themeMode: state.themeMode,
                interfaceZoom: state.interfaceZoom,
                episodeCardBgType: state.episodeCardBgType,
                episodeCardBgColor: state.episodeCardBgColor,

                // Player Controls
                seekTime: state.seekTime,
                shiftSeekTime: state.shiftSeekTime,
                pauseWhenMinimized: state.pauseWhenMinimized,
                surroundSound: state.surroundSound,

                // Hardware
                hardwareDecoding: state.hardwareDecoding,
                nvidiaGpuProcessing: state.nvidiaGpuProcessing,

                // Player stream buffer (mpv cache; torrent settings are persisted in Core SQLite)
                playbackBuffer: state.playbackBuffer,
                displayFont: state.displayFont,
            }),
            onRehydrateStorage: () => (state) => {
                if (state) {
                    applyThemeCssVariables(state.themeMode);
                    applyZoom(state.interfaceZoom);
                    applyEpisodeCardCssVariables(state.episodeCardBgType, state.episodeCardBgColor);
                    applyDisplayFontCssVariable(state.displayFont || 'sans');
                }
            },
        }
    )
);
