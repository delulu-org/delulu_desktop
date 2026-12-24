import { useEffect, useRef, useState } from 'react';
import { getCurrentWindow } from '@tauri-apps/api/window';

// Tauri 2 has no minimize event. On Windows a minimize/restore shows up as a
// resize (0x0 on minimize) and a blur, so both re-read the OS minimized state.
export function useWindowMinimized(): boolean {
    const [minimized, setMinimized] = useState(false);
    const minimizedRef = useRef(false);

    useEffect(() => {
        const appWindow = getCurrentWindow();
        let unlistenResize: (() => void) | undefined;
        let unlistenFocus: (() => void) | undefined;
        let cancelled = false;

        const sync = async () => {
            const value = await appWindow.isMinimized().catch(() => false);
            if (cancelled) return;
            minimizedRef.current = value;
            setMinimized(value);
        };

        appWindow
            .onResized(({ payload: size }) => {
                if (size.width === 0 || minimizedRef.current) void sync();
            })
            .then((fn) => {
                if (cancelled) fn();
                else unlistenResize = fn;
            })
            .catch(() => {});

        appWindow
            .onFocusChanged(({ payload: focused }) => {
                if (!focused || minimizedRef.current) void sync();
            })
            .then((fn) => {
                if (cancelled) fn();
                else unlistenFocus = fn;
            })
            .catch(() => {});

        return () => {
            cancelled = true;
            unlistenResize?.();
            unlistenFocus?.();
        };
    }, []);

    return minimized;
}
