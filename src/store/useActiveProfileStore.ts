import { create } from 'zustand';
import { clearScrollRegistry } from '../utils/scrollRegistry';
import { useSettingsStore } from './useSettingsStore';

export interface ActiveProfile {
    id: string;
    owner_id?: string;
    name: string;
    avatar_seed?: string | null;
    avatarSeed?: string | null;
    has_pin?: boolean;
    hasPin?: boolean;
    is_root?: boolean;
    isOwner?: boolean;
    preferred_audio_lang?: string | null;
    preferred_sub_lang?: string | null;
    created_at?: string | number;
}

interface ActiveProfileStore {
    activeProfile: ActiveProfile | null;
    isLoginMode: boolean;
    sessionExpiredReason: string | null;
    setActiveProfile: (profile: ActiveProfile | null) => void;
    clearActiveProfile: () => void;
    kickToWhosWatching: (reason: string) => void;
    clearSessionExpiredReason: () => void;
    setIsLoginMode: (isLogin: boolean) => void;
    switchToLogin: () => void;
}

function resetAppState() {
    if (typeof window !== 'undefined') {
        window.location.hash = '#/';
        window.scrollTo(0, 0);
        clearScrollRegistry();
        try {
            sessionStorage.clear();
        } catch {
            // Ignore sessionStorage restrictions if any
        }
    }
}

/**
 * In-memory active profile session & auth view state.
 * 
 * NOTE: Intentionally NEVER persisted in localStorage!
 * When the app is closed and reopened (or refreshed), `activeProfile` is ALWAYS null,
 * strictly guaranteeing that the "Who's Watching?" gate is shown first with 0ms split-second leaks.
 */
export const useActiveProfileStore = create<ActiveProfileStore>((set) => ({
    activeProfile: null,
    isLoginMode: true,
    sessionExpiredReason: null,
    setActiveProfile: (profile) => {
        resetAppState();
        set({ activeProfile: profile, isLoginMode: false, sessionExpiredReason: null });
        if (profile) {
            void useSettingsStore.getState().fetchPreferences();
            void useSettingsStore.getState().fetchEngineSettings();
        }
    },
    clearActiveProfile: () => {
        resetAppState();
        useSettingsStore.getState().resetProfilePreferences();
        set({ activeProfile: null, isLoginMode: false, sessionExpiredReason: null });
    },
    kickToWhosWatching: (reason) => {
        resetAppState();
        useSettingsStore.getState().resetProfilePreferences();
        set({ activeProfile: null, isLoginMode: false, sessionExpiredReason: reason });
    },
    clearSessionExpiredReason: () => set({ sessionExpiredReason: null }),
    setIsLoginMode: (isLogin) => set({ isLoginMode: isLogin }),
    switchToLogin: () => {
        resetAppState();
        useSettingsStore.getState().resetProfilePreferences();
        set({ activeProfile: null, isLoginMode: true, sessionExpiredReason: null });
    },
}));
