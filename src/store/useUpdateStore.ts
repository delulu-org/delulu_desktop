import { create } from 'zustand';
import { check, type Update } from '@tauri-apps/plugin-updater';
import { relaunch } from '@tauri-apps/plugin-process';

export type UpdateStatus =
    | 'idle'
    | 'checking'
    | 'up-to-date'
    | 'available'
    | 'downloading'
    | 'ready'
    | 'error';

interface UpdateStoreState {
    status: UpdateStatus;
    availableVersion: string | null;
    downloadProgress: number;
    lastCheckedLabel: string;
    errorMessage: string | null;
    pendingUpdate: Update | null;
    checkForUpdates: (options?: { silent?: boolean }) => Promise<string | null>;
    downloadAndInstall: () => Promise<void>;
    handlePrimaryAction: () => void;
}

export const useUpdateStore = create<UpdateStoreState>((set, get) => ({
    status: 'idle',
    availableVersion: null,
    downloadProgress: 0,
    lastCheckedLabel: 'Not checked yet',
    errorMessage: null,
    pendingUpdate: null,

    checkForUpdates: async (options) => {
        const { status } = get();
        if (status === 'checking' || status === 'downloading' || status === 'ready') {
            return get().availableVersion;
        }

        if (!options?.silent) {
            set({ status: 'checking', errorMessage: null });
        }

        try {
            const update = await check();
            if (update?.available) {
                set({
                    pendingUpdate: update,
                    availableVersion: update.version,
                    status: 'available',
                    lastCheckedLabel: 'Last checked just now',
                    errorMessage: null,
                });
                return update.version;
            }

            set({
                pendingUpdate: null,
                availableVersion: null,
                status: 'up-to-date',
                lastCheckedLabel: 'Last checked just now',
                errorMessage: null,
            });
            return null;
        } catch (err) {
            if (options?.silent) return null;
            const msg = err instanceof Error ? err.message : String(err);
            set({
                status: 'error',
                errorMessage: msg || 'Could not check for updates',
            });
            return null;
        }
    },

    downloadAndInstall: async () => {
        const update = get().pendingUpdate;
        if (!update) {
            await get().checkForUpdates();
            return;
        }

        set({ status: 'downloading', downloadProgress: 0, errorMessage: null });

        let downloaded = 0;
        let total = 0;

        try {
            await update.downloadAndInstall((event) => {
                if (event.event === 'Started') {
                    total = event.data.contentLength ?? 0;
                } else if (event.event === 'Progress') {
                    downloaded += event.data.chunkLength;
                    if (total > 0) {
                        set({
                            downloadProgress: Math.min(100, Math.round((downloaded / total) * 100)),
                        });
                    }
                } else if (event.event === 'Finished') {
                    set({ downloadProgress: 100 });
                }
            });
            set({ status: 'ready', downloadProgress: 100 });
        } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            set({
                status: 'error',
                errorMessage: msg || 'Failed to download update',
            });
        }
    },

    handlePrimaryAction: () => {
        const { status } = get();
        if (status === 'available') {
            void get().downloadAndInstall();
            return;
        }
        if (status === 'ready') {
            void relaunch();
            return;
        }
        void get().checkForUpdates();
    },
}));
