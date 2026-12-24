import { create } from 'zustand';
import {
    buildSkipCacheKey,
    fetchDeluluSkip,
    type DeluluSkipResponse,
    type SkipQueryParams,
} from '../utils/delulu-skip';

export interface SkipStoreState {
    /** Session-only in-memory cache (clears automatically on app reboot). */
    items: Record<string, DeluluSkipResponse | null>;
    fetchSkipSegments: (params: SkipQueryParams) => Promise<DeluluSkipResponse | null>;
    getCachedSkipSegments: (params: SkipQueryParams) => DeluluSkipResponse | null | undefined;
    clear: () => void;
}

const inFlightRequests = new Map<string, Promise<DeluluSkipResponse | null>>();

export const useSkipStore = create<SkipStoreState>((set, get) => ({
    items: {},

    getCachedSkipSegments: (params) => {
        const key = buildSkipCacheKey(params);
        if (!key) return undefined;
        return Object.prototype.hasOwnProperty.call(get().items, key) ? get().items[key] : undefined;
    },

    fetchSkipSegments: async (params) => {
        const key = buildSkipCacheKey(params);
        if (!key) return null;

        const items = get().items;
        if (Object.prototype.hasOwnProperty.call(items, key)) {
            return items[key];
        }

        const pending = inFlightRequests.get(key);
        if (pending) return pending;

        const request = fetchDeluluSkip(params)
            .then((res) => {
                set((state) => ({
                    items: { ...state.items, [key]: res },
                }));
                return res;
            })
            .catch(() => null)
            .finally(() => {
                inFlightRequests.delete(key);
            });

        inFlightRequests.set(key, request);
        return request;
    },

    clear: () => {
        inFlightRequests.clear();
        set({ items: {} });
    },
}));
