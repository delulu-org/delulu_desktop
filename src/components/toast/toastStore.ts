import { create } from 'zustand';

export type ToastVariant = 'default' | 'error' | 'success';

interface ToastOptions {
    variant?: ToastVariant;
    durationMs?: number;
    actionLabel?: string;
    onClick?: () => void;
}

interface ToastState {
    message: string | null;
    variant: ToastVariant;
    actionLabel: string | null;
    onClick: (() => void) | null;
    showToast: (message: string, options?: ToastOptions) => void;
    clearToast: () => void;
}

let toastTimer: number | null = null;

export const useToastStore = create<ToastState>((set) => ({
    message: null,
    variant: 'default',
    actionLabel: null,
    onClick: null,
    showToast: (message, options) => {
        const variant = options?.variant ?? 'default';
        const durationMs = options?.durationMs ?? 2200;
        const actionLabel = options?.actionLabel ?? null;
        const onClick = options?.onClick ?? null;

        if (toastTimer !== null) {
            window.clearTimeout(toastTimer);
            toastTimer = null;
        }

        set({ message, variant, actionLabel, onClick });

        if (durationMs > 0) {
            toastTimer = window.setTimeout(() => {
                toastTimer = null;
                set({ message: null, actionLabel: null, onClick: null });
            }, durationMs);
        }
    },
    clearToast: () => {
        if (toastTimer !== null) {
            window.clearTimeout(toastTimer);
            toastTimer = null;
        }
        set({ message: null, actionLabel: null, onClick: null });
    },
}));

export const showToast = (message: string, options?: ToastOptions) => {
    useToastStore.getState().showToast(message, options);
};
