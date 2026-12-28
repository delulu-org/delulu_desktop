import { lazy, Suspense, useEffect, useState, useRef } from 'react';
import { HashRouter, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useUpdateStore } from './store/useUpdateStore';
import { Navigation, RouteScrollManager } from './components/nav';
import { Home } from './pages/home';
import { SearchPage } from './pages/search';
import { ErrorBoundary } from './common_comps/ErrorBoundary';
import { ToastContainer, showToast } from './components/toast';
import { BrowseSkeleton } from './pages/movie_tv/common';
import { DetailsSkeleton } from './pages/movie_tv_detail';
import { initIdleRoutePreload } from './utils/routePreload';
import {
    useSettingsStore,
    applyEpisodeCardCssVariables,
    applyThemeCssVariables,
} from './store/useSettingsStore';
import { useActiveProfileStore } from './store/useActiveProfileStore';
import { WindowControls } from './components/nav/common/WindowControls';
import './components/nav/default_nav/DefaultNav.css';
import './common_comps/app_logo/AppLogo.css';
import { WhosWatchingPage } from './pages/whos_watching';
import { LoginPage } from './pages/login';
import { engineApi, deeplinkApi, setOnProfileSessionExpired } from '@delulu/shell';
import { useAuthCallbackStore } from './store/useAuthCallbackStore';
import { useAccountStore } from './store/useAccountStore';
import { useLibraryStore } from './store/useLibraryStore';
import { useAddonStore } from './store/useAddonStore';
import { useWatchingStore } from './store/useWatchingStore';
import { usePlayerStore } from './store/usePlayerStore';
import { initPlayerEventListeners } from './store/player/playerEvents';
import { PlayerOverlay, SourcePickerModal } from './components/player';
import './styles/index.css';

// Lazy-load secondary tabs on demand, pre-warmed during idle time
const Movies = lazy(() => import('./pages/movie_tv/Movies').then((m) => ({ default: m.Movies })));
const TvShows = lazy(() => import('./pages/movie_tv/TvShows').then((m) => ({ default: m.TvShows })));
const Random = lazy(() => import('./pages/random').then((m) => ({ default: m.Random })));
const DetailsPage = lazy(() => import('./pages/movie_tv_detail').then((m) => ({ default: m.DetailsPage })));
const PersonPage = lazy(() => import('./pages/person'));
const Settings = lazy(() => import('./pages/settings').then((m) => ({ default: m.Settings })));
const LibraryPage = lazy(() => import('./pages/library').then((m) => ({ default: m.LibraryPage })));
const AddonsPage = lazy(() => import('./pages/addons'));

function AppShell() {
    const uiMode = useSettingsStore((state) => state.uiMode);
    const isPlayerOpen = usePlayerStore((state) => state.isOpen);
    const location = useLocation();
    const navigate = useNavigate();

    useEffect(() => {
        let cancelled = false;
        try {
            if (localStorage.getItem('delulu_auto_check_updates') === 'false') return;
        } catch {
            // Proceed if storage is unavailable
        }

        const timer = window.setTimeout(() => {
            useUpdateStore
                .getState()
                .checkForUpdates({ silent: true })
                .then((version) => {
                    if (cancelled || !version) return;
                    showToast(`Update v${version} is available`, {
                        actionLabel: 'View',
                        durationMs: 8000,
                        onClick: () => navigate('/settings?tab=updates'),
                    });
                });
        }, 3000);

        return () => {
            cancelled = true;
            window.clearTimeout(timer);
        };
    }, [navigate]);

    useEffect(() => {
        let unlisten: (() => void) | undefined;
        let cancelled = false;

        const openAddonInstall = (manifestUrl: string) => {
            navigate(`/addons?install=${encodeURIComponent(manifestUrl)}`);
        };

        deeplinkApi
            .takePendingAddonInstall()
            .then((pending) => {
                if (pending?.manifest_url) {
                    openAddonInstall(pending.manifest_url);
                }
            })
            .catch(() => {});

        deeplinkApi
            .onAddonInstall((payload) => {
                if (!cancelled && payload?.manifest_url) {
                    openAddonInstall(payload.manifest_url);
                }
            })
            .then((fn) => {
                if (cancelled) fn();
                else unlisten = fn;
            })
            .catch(() => {});

        return () => {
            cancelled = true;
            if (unlisten) unlisten();
        };
    }, [navigate]);

    const isDetailsPage = location.pathname.startsWith('/details/') || location.pathname.startsWith('/person/');
    const isLeftNavActive = uiMode === 'left-aligned' && !isDetailsPage;

    return (
        <div style={{ display: isPlayerOpen ? 'none' : 'contents' }}>
            <ErrorBoundary fallbackTitle="Navigation error">
                <Navigation />
            </ErrorBoundary>
            <main className={`app-main-content ${isLeftNavActive ? 'left-nav-active' : ''}`}>
                <ErrorBoundary
                    resetKey={location.pathname + location.search}
                    onGoHome={() => navigate('/')}
                >
                    <Routes>
                        {/* Home is the landing view: mounted immediately with zero ghost-skeleton flicker */}
                        <Route path="/" element={<Home />} />
                    <Route path="/search" element={<SearchPage />} />

                    {/* Secondary views: scoped to their own exact skeleton fallbacks */}
                    <Route
                        path="/movies"
                        element={
                            <Suspense fallback={<BrowseSkeleton />}>
                                <Movies />
                            </Suspense>
                        }
                    />
                    <Route
                        path="/tv-shows"
                        element={
                            <Suspense fallback={<BrowseSkeleton isTv />}>
                                <TvShows />
                            </Suspense>
                        }
                    />
                    <Route
                        path="/random"
                        element={
                            <Suspense fallback={<div className="random-page" />}>
                                <Random />
                            </Suspense>
                        }
                    />
                    <Route
                        path="/details/:mediaType/:id"
                        element={
                            <Suspense fallback={<DetailsSkeleton />}>
                                <DetailsPage />
                            </Suspense>
                        }
                    />
                    <Route
                        path="/person/:id"
                        element={
                            <Suspense fallback={<div className="person-page" />}>
                                <PersonPage />
                            </Suspense>
                        }
                    />
                    <Route
                        path="/settings"
                        element={
                            <Suspense fallback={<div className="settings-page" />}>
                                <Settings />
                            </Suspense>
                        }
                    />
                    <Route
                        path="/library"
                        element={
                            <Suspense fallback={<div className="library-page" />}>
                                <LibraryPage />
                            </Suspense>
                        }
                    />
                    <Route
                        path="/addons"
                        element={
                            <Suspense fallback={<div className="addons-page" />}>
                                <AddonsPage />
                            </Suspense>
                        }
                    />

                    <Route path="*" element={<Navigate to="/" replace />} />
                    </Routes>
                </ErrorBoundary>
            </main>
        </div>
    );
}

export default function App() {
    const activeProfile = useActiveProfileStore((state) => state.activeProfile);
    const setActiveProfile = useActiveProfileStore((state) => state.setActiveProfile);
    const isLoginMode = useActiveProfileStore((state) => state.isLoginMode);
    const setIsLoginMode = useActiveProfileStore((state) => state.setIsLoginMode);
    const [isCheckingAccount, setIsCheckingAccount] = useState<boolean>(true);
    const hasCheckedAccount = useRef<boolean>(false);
    const themeMode = useSettingsStore((state) => state.themeMode);
    const episodeCardBgType = useSettingsStore((state) => state.episodeCardBgType);
    const episodeCardBgColor = useSettingsStore((state) => state.episodeCardBgColor);
    const isPlayerOpen = usePlayerStore((state) => state.isOpen);

    // Toggle window/body background for MPV HWND rendering:
    // When player is active, the entire webview must be transparent so the native MPV underlay shows through.
    useEffect(() => {
        if (isPlayerOpen) {
            document.body.style.background = 'transparent';
            document.documentElement.style.background = 'transparent';
            const root = document.getElementById('root');
            if (root) root.style.background = 'transparent';
        } else {
            document.body.style.background = '';
            document.documentElement.style.background = '';
            const root = document.getElementById('root');
            if (root) root.style.background = '';
        }
        return () => {
            document.body.style.background = '';
            document.documentElement.style.background = '';
            const root = document.getElementById('root');
            if (root) root.style.background = '';
        };
    }, [isPlayerOpen]);

    // ── Deep-link auth callbacks: shell-level, route-independent handling ──
    // OAuth/confirmation callbacks must not depend on which page is mounted:
    // they arrive via (1) the Rust pending buffer (cold start / early arrival
    // before any webview listener existed) and (2) the live deep-link event.
    // Both are funneled into a small Zustand store the login view consumes.
    useEffect(() => {
        const deliver = (payload: { raw_url: string; code?: string | null; state?: string | null; token_hash?: string | null; type?: string | null } | null) => {
            if (payload && (payload.code || payload.token_hash)) {
                useAuthCallbackStore.getState().deliverCallback(payload);
            }
        };

        // 1. Drain callbacks buffered in Rust (cold start / no-listener case).
        deeplinkApi.takePendingAuthCallback()
            .then((pending) => deliver(pending))
            .catch((err) => console.warn('[Delulu Shell] Failed to drain pending auth callback:', err));

        // 2. Live events (while the app is up and any page is mounted).
        let cancelled = false;
        let unlisten: (() => void) | undefined;
        deeplinkApi.onAuthCallback((payload) => deliver(payload))
            .then((fn) => {
                if (cancelled) fn();
                else unlisten = fn;
            })
            .catch((err) => console.warn('[Delulu Shell] Failed to subscribe to deep-link events:', err));

        return () => {
            cancelled = true;
            unlisten?.();
        };
    }, []);

    useEffect(() => {
        applyEpisodeCardCssVariables(episodeCardBgType || 'glass', episodeCardBgColor || '#121212');
    }, [episodeCardBgType, episodeCardBgColor]);

    useEffect(() => {
        applyThemeCssVariables(themeMode || 'midnight');
    }, [themeMode]);

    useEffect(() => {
        initPlayerEventListeners();
    }, []);

    useEffect(() => {
        setOnProfileSessionExpired(() => {
            if (usePlayerStore.getState().isOpen) {
                usePlayerStore.getState().closePlayer();
            }
            const msg = 'This profile session ended or was signed in on another device. Please select a profile again.';
            showToast(msg, { variant: 'error', durationMs: 4500 });
            useActiveProfileStore.getState().kickToWhosWatching(msg);
        });
        return () => setOnProfileSessionExpired(null);
    }, []);

    useEffect(() => {
        const handleOffline = () => {
            showToast('No internet connection', { variant: 'error', durationMs: 4000 });
        };
        const handleOnline = () => {
            showToast('Back online', { variant: 'success', durationMs: 2500 });
        };
        window.addEventListener('offline', handleOffline);
        window.addEventListener('online', handleOnline);
        return () => {
            window.removeEventListener('offline', handleOffline);
            window.removeEventListener('online', handleOnline);
        };
    }, []);

    useEffect(() => {
        useLibraryStore.getState().clearLibrary();
        useAddonStore.getState().clearStore();
        useWatchingStore.getState().clear();

        if (activeProfile?.id) {
            useLibraryStore.getState().initLibrary();
            useAddonStore.getState().fetchInstalledAddons();
            useWatchingStore.getState().fetchContinueWatching(true);
        }
    }, [activeProfile?.id]);

    useEffect(() => {
        // Pre-warm primary tabs in background idle time for zero-latency clicks without RAM bloat
        initIdleRoutePreload();

        if (hasCheckedAccount.current) return;
        hasCheckedAccount.current = true;

        // Check whether any account (local or online) exists in Delulu Core
        engineApi.getAccount()
            .then((res) => {
                console.log('[Delulu Shell] Core Account Status:', res);
                if (res && res.account) {
                    useAccountStore.getState().setAccount(res.account);
                }
                if (res && res.has_account) {
                    setIsLoginMode(false);
                } else {
                    setIsLoginMode(true);
                }
            })
            .catch((err) => {
                console.warn('[Delulu Shell] Could not fetch account status (first boot or offline):', err);
                setIsLoginMode(true);
            })
            .finally(() => {
                setIsCheckingAccount(false);
            });
    }, []);

    // 0. Splash / Account Verification Loading Gate
    if (isCheckingAccount) {
        return (
            <div
                style={{
                    height: '100vh',
                    width: '100vw',
                    backgroundColor: '#07080b',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                }}
            >
                <div
                    style={{
                        width: 32,
                        height: 32,
                        border: '3px solid rgba(255, 255, 255, 0.1)',
                        borderTopColor: '#3b82f6',
                        borderRadius: '50%',
                        animation: 'spin 0.8s linear infinite',
                    }}
                />
            </div>
        );
    }

    // 1 & 2. Pre-app Auth / Profile Gate: share one persistent navbar so logo & window controls never repaint
    if (isLoginMode || !activeProfile) {
        return (
            <>
                {isLoginMode ? (
                    <LoginPage
                        onSuccess={(profile) => {
                            setIsLoginMode(false);
                            if (profile) {
                                setActiveProfile(profile);
                            }
                        }}
                        onContinueLocal={() => {
                            setIsLoginMode(false);
                        }}
                    />
                ) : (
                    <WhosWatchingPage />
                )}
                <ToastContainer />
                <nav className="navbar navbar-player-mode" style={{ zIndex: 1000000 }}>
                    <div className="navbar-drag-region" data-tauri-drag-region />
                    <div className="navbar-left">
                        <div className="app-logo app-logo--md" title="Delulu">
                            <img src="/icon.png" alt="Delulu Logo" className="app-logo-icon" />
                        </div>
                    </div>
                    <div className="navbar-right">
                        <WindowControls />
                    </div>
                </nav>
            </>
        );
    }

    return (
        <HashRouter key={activeProfile.id}>
            <RouteScrollManager />
            <AppShell />
            <ErrorBoundary
                fallbackTitle="Player crashed"
                onReset={() => usePlayerStore.getState().closePlayer()}
            >
                <PlayerOverlay />
            </ErrorBoundary>
            <SourcePickerModal />
            <ToastContainer />
        </HashRouter>
    );
}
