// ============================================================================
// Backward-compatibility Facade for useUserProfileStore
// Delegates all state and operations to the unified useSettingsStore
// ============================================================================

import {
    useSettingsStore,
    applyZoom,
    applyThemeCssVariables,
    applyEpisodeCardCssVariables,
    type UiMode,
    type ThemeMode,
    type InterfaceZoom,
    type EpisodeCardBgType,
} from './useSettingsStore';

export { applyZoom, applyThemeCssVariables, applyEpisodeCardCssVariables };
export type { UiMode, ThemeMode, InterfaceZoom, EpisodeCardBgType };

export interface UserProfile {
    name: string;
    avatarUrl: string;
    uiMode: UiMode;
    episodeCardBgType: EpisodeCardBgType;
    episodeCardBgColor: string;
    themeMode: ThemeMode;
    interfaceZoom: InterfaceZoom;
}

export interface UserProfileStoreShape {
    profile: UserProfile;
    updateProfile: (name: string, avatarUrl: string) => void;
    updateUiMode: (mode: UiMode) => void;
    updateEpisodeCardBg: (type: EpisodeCardBgType, color?: string) => void;
    updateThemeMode: (mode: ThemeMode) => void;
    updateInterfaceZoom: (zoom: InterfaceZoom) => void;
}

export const useUserProfileStore = <T>(
    selector: (state: UserProfileStoreShape) => T
): T => {
    return useSettingsStore((settings) => {
        const shape: UserProfileStoreShape = {
            profile: {
                name: 'User',
                avatarUrl: '',
                uiMode: settings.uiMode,
                episodeCardBgType: settings.episodeCardBgType,
                episodeCardBgColor: settings.episodeCardBgColor,
                themeMode: settings.themeMode,
                interfaceZoom: settings.interfaceZoom,
            },
            updateProfile: () => {},
            updateUiMode: settings.setUiMode,
            updateEpisodeCardBg: settings.setEpisodeCardBg,
            updateThemeMode: settings.setThemeMode,
            updateInterfaceZoom: settings.setInterfaceZoom,
        };
        return selector(shape);
    });
};
