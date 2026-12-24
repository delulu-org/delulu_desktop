import { useState, useEffect, useRef } from 'react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { engineApi } from '@delulu/shell';
import { useActiveProfileStore } from '../../../store/useActiveProfileStore';
import './WindowControls.css';

interface WindowControlsProps {
    className?: string;
}

export function WindowControls({ className = '' }: WindowControlsProps) {
    const [isMaximized, setIsMaximized] = useState(false);
    const checkInFlight = useRef(false);

    useEffect(() => {
        const appWindow = getCurrentWindow();
        const checkState = async () => {
            if (checkInFlight.current) return;
            checkInFlight.current = true;
            try {
                const maximized = await appWindow.isMaximized();
                setIsMaximized(maximized);
            } catch { /* ignore */ } finally {
                checkInFlight.current = false;
            }
        };
        checkState();

        let timer: ReturnType<typeof setTimeout> | null = null;
        const unlisten = appWindow.onResized(() => {
            if (timer) clearTimeout(timer);
            timer = setTimeout(() => { checkState(); }, 100);
        });

        return () => {
            if (timer) clearTimeout(timer);
            unlisten.then(fn => fn());
        };
    }, []);

    const handleMinimize = async () => {
        try { await getCurrentWindow().minimize(); } catch { /* ignore */ }
    };

    const actionInFlight = useRef(false);

    const handleMiddleButton = async () => {
        if (actionInFlight.current) return;
        actionInFlight.current = true;
        try {
            const appWindow = getCurrentWindow();
            await appWindow.toggleMaximize();
            const maximized = await appWindow.isMaximized();
            setIsMaximized(maximized);
        } catch { /* ignore */ } finally {
            actionInFlight.current = false;
        }
    };

    const activeProfile = useActiveProfileStore((state) => state.activeProfile);

    const handleClose = async () => {
        try {
            if (activeProfile?.id) {
                await engineApi.releaseProfile(activeProfile.id).catch(() => {});
            }
            await getCurrentWindow().close();
        } catch { /* ignore */ }
    };

    return (
        <div className={`navbar-window-controls ${className}`}>
            <button
                className="navbar-window-btn"
                onClick={handleMinimize}
                aria-label="Minimize"
                data-tooltip="Minimize"
                data-tooltip-side="bottom"
            >
                <svg width="10" height="10" viewBox="0 0 10 10">
                    <rect y="4" width="10" height="1.5" fill="currentColor" />
                </svg>
            </button>
            <button
                className="navbar-window-btn"
                onClick={handleMiddleButton}
                aria-label={isMaximized ? 'Restore' : 'Maximize'}
                data-tooltip={isMaximized ? 'Restore' : 'Maximize'}
                data-tooltip-side="bottom"
            >
                {isMaximized ? (
                    <svg width="10" height="10" viewBox="0 0 10 10">
                        <path d="M2 0h8v8h-2v2H0V2h2V0zm6 1.5H3v5h5v-5z" fill="currentColor" />
                    </svg>
                ) : (
                    <svg width="10" height="10" viewBox="0 0 10 10">
                        <rect x="0.5" y="0.5" width="9" height="9"
                            stroke="currentColor" strokeWidth="1" fill="none" />
                    </svg>
                )}
            </button>
            <button
                className="navbar-window-btn navbar-window-btn-close"
                onClick={handleClose}
                aria-label="Close"
                data-tooltip="Close"
                data-tooltip-side="bottom"
            >
                <svg width="10" height="10" viewBox="0 0 10 10">
                    <path d="M1 1l8 8M9 1L1 9"
                        stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
            </button>
        </div>
    );
}
