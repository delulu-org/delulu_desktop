import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { MediaCard, SearchCard } from '@delulu/shell';
import { useActiveProfileStore } from './useActiveProfileStore';

export type SearchFilterType = 'all' | 'movie' | 'tv' | 'person';

export interface RecentSearchItem {
    id: number;
    title: string;
    mediaType: 'movie' | 'tv' | 'person';
    posterPath: string | null;
}

const MAX_RECENT = 10;

function getProfileKey(): string {
    return useActiveProfileStore.getState().activeProfile?.id ?? 'default';
}

interface SearchStoreState {
    recentByProfile: Record<string, RecentSearchItem[]>;
    queriesByProfile: Record<string, string[]>;
    addRecentItem: (item: MediaCard | SearchCard) => void;
    addRecentQuery: (query: string) => void;
    removeRecentQuery: (query: string) => void;
    clearHistory: () => void;
}

export const useSearchStore = create<SearchStoreState>()(
    persist(
        (set) => ({
            recentByProfile: {},
            queriesByProfile: {},

            addRecentItem: (item) =>
                set((state) => {
                    const key = getProfileKey();
                    const prev = state.recentByProfile[key] ?? [];
                    const entry: RecentSearchItem = {
                        id: item.id,
                        title: item.title,
                        mediaType: item.media_type as 'movie' | 'tv' | 'person',
                        posterPath: item.poster_path,
                    };
                    const next = [
                        entry,
                        ...prev.filter((r) => !(r.id === entry.id && r.mediaType === entry.mediaType)),
                    ].slice(0, MAX_RECENT);
                    return { recentByProfile: { ...state.recentByProfile, [key]: next } };
                }),

            addRecentQuery: (query) =>
                set((state) => {
                    const trimmed = query.trim();
                    if (trimmed.length < 2) return state;
                    const key = getProfileKey();
                    const prev = state.queriesByProfile[key] ?? [];
                    const next = [
                        trimmed,
                        ...prev.filter((q) => q.toLowerCase() !== trimmed.toLowerCase()),
                    ].slice(0, MAX_RECENT);
                    return { queriesByProfile: { ...state.queriesByProfile, [key]: next } };
                }),

            removeRecentQuery: (query) =>
                set((state) => {
                    const key = getProfileKey();
                    const prev = state.queriesByProfile[key] ?? [];
                    return {
                        queriesByProfile: {
                            ...state.queriesByProfile,
                            [key]: prev.filter((q) => q !== query),
                        },
                    };
                }),

            clearHistory: () =>
                set((state) => {
                    const key = getProfileKey();
                    return {
                        recentByProfile: { ...state.recentByProfile, [key]: [] },
                        queriesByProfile: { ...state.queriesByProfile, [key]: [] },
                    };
                }),
        }),
        { name: 'delulu-search-storage' }
    )
);
