import { create } from 'zustand';

export type ToastVariant = 'default' | 'error' | 'success';

interface ToastOptions {
    variant?: ToastVariant;
    durationMs?: number;
}

interface ToastState {
    message: string | null;
    variant: ToastVariant;
    showToast: (message: string, options?: ToastOptions) => void;
    clearToast: () => void;
}

let toastTimer: number | null = null;

export const useToastStore = create<ToastState>((set) => ({
    message: null,
    variant: 'default',
    showToast: (message, options) => {
        const variant = options?.variant ?? 'default';
        const durationMs = options?.durationMs ?? 2200;

        if (toastTimer !== null) {
            window.clearTimeout(toastTimer);
            toastTimer = null;
        }

        set({ message, variant });

        if (durationMs > 0) {
            toastTimer = window.setTimeout(() => {
                toastTimer = null;
                set({ message: null });
            }, durationMs);
        }
    },
    clearToast: () => {
        if (toastTimer !== null) {
            window.clearTimeout(toastTimer);
            toastTimer = null;
        }
        set({ message: null });
    },
}));

export const showToast = (message: string, options?: ToastOptions) => {
    useToastStore.getState().showToast(message, options);
};
