import { create } from 'zustand';
import { engineApi, type PlayerMetaPayload } from '@delulu/shell';

export interface PlayerMetaStore {
    /** Session-only in-memory cache (clears on app reboot so fresh metadata is fetched). */
    items: Record<string, PlayerMetaPayload>;

    fetchPlayerMeta: (
        mediaType: 'movie' | 'tv' | string,
        id: number,
        seasonNumber?: number,
        episodeNumber?: number
    ) => Promise<PlayerMetaPayload | null>;
}

const inFlightRequests = new Map<string, Promise<PlayerMetaPayload | null>>();

function getMetaKey(
    mediaType: string,
    id: number | string,
    seasonNumber?: number,
    episodeNumber?: number
): string {
    return mediaType === 'tv' && seasonNumber !== undefined && episodeNumber !== undefined
        ? `${mediaType}:${id}:s${seasonNumber}e${episodeNumber}`
        : `${mediaType}:${id}`;
}

export const usePlayerMetaStore = create<PlayerMetaStore>((set, get) => ({
    items: {},

    fetchPlayerMeta: async (mediaType, id, seasonNumber, episodeNumber) => {
        if (!id || isNaN(id) || id <= 0) return null;

        const key = getMetaKey(mediaType, id, seasonNumber, episodeNumber);
        const cached = get().items[key];
        if (cached) return cached;

        const pending = inFlightRequests.get(key);
        if (pending) return pending;

        const request = engineApi
            .getPlayerMeta(mediaType, id, seasonNumber, episodeNumber)
            .then((meta) => {
                set((state) => ({ items: { ...state.items, [key]: meta } }));
                return meta;
            })
            .catch((err) => {
                console.warn('[usePlayerMetaStore] getPlayerMeta failed:', err);
                return null;
            })
            .finally(() => {
                inFlightRequests.delete(key);
            });

        inFlightRequests.set(key, request);
        return request;
    },
}));
