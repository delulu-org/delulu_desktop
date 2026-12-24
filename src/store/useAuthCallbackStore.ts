import { create } from 'zustand';
import type { DeepLinkAuthEventPayload } from '@delulu/shell';

interface AuthCallbackStore {
    /**
     * Oldest not-yet-processed auth callback payload, or `null`.
     *
     * Fed from two paths, in order of arrival:
     *  - the `take_pending_auth_callback` boot drain (Rust-side buffering of
     *    callbacks that arrived before any page was listening), then
     *  - the live `delulu://auth/callback` event listener.
     *
     * Deduplication is by `raw_url` (unique per callback), so a callback that
     * arrives via both paths is processed exactly once.
     */
    callback: DeepLinkAuthEventPayload | null;
    /** Drop a consumed callback (after processing succeeded or was rejected as duplicate). */
    clearCallback: () => void;
    /** Push a payload that is not the one already pending (otherwise ignored). */
    deliverCallback: (payload: DeepLinkAuthEventPayload) => void;
}

export const useAuthCallbackStore = create<AuthCallbackStore>((set) => ({
    callback: null,
    clearCallback: () => set({ callback: null }),
    deliverCallback: (payload) =>
        set((state) => {
            if (state.callback && state.callback.raw_url === payload.raw_url) {
                return state; // duplicate delivery (event + drained buffer) — keep the pending one
            }
            return { callback: payload };
        }),
}));
