import { Link, useLocation } from 'react-router-dom';
import { Clapperboard, Tv, Dices, LibraryBig, Settings } from 'lucide-react';
import { WindowControls, SearchButton, ProfileButton, AddonNavIcon } from '../common';
import { AppLogo, Tooltip } from '../../../common_comps';
import { preloadRoute } from '../../../utils/routePreload';
import './LeftAlignedNav.css';

const NAV_ICON_SIZE = 24;

function HomeNavIcon({ size = NAV_ICON_SIZE }: { size?: number }) {
    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="nav-home-icon"
        >
            <path d="M 11.2 3.4 a 1.2 1.2 0 0 0 -0.4 0.5 L 2.6 11.2 a 0.7 0.7 0 0 0 0.5 1.3 H 5.5 V 19 a 1.5 1.5 0 0 0 1.5 1.5 h 2.7 V 14.5 a 1 1 0 0 1 1 -1 h 2.6 a 1 1 0 0 1 1 1 v 6 H 17 a 1.5 1.5 0 0 0 1.5 -1.5 V 12.5 H 20.9 a 0.7 0.7 0 0 0 0.5 -1.3 L 13.2 3.9 a 1.2 1.2 0 0 0 -2 0 Z" />
        </svg>
    );
}

interface LeftAlignedNavProps {
    onSearchClick?: () => void;
    onUserClick?: () => void;
}

export function LeftAlignedNav({ onSearchClick, onUserClick }: LeftAlignedNavProps) {
    const location = useLocation();
    const isDetailsPage = location.pathname.startsWith('/details/') || location.pathname.startsWith('/person/');

    const isActive = (path: string) =>
        location.pathname === path ||
        (path === '/library' && location.pathname.startsWith('/library')) ||
        (path === '/addons' && location.pathname.startsWith('/addons'));

    const handleNavClick = (path: string) => {
        if (location.pathname === path) {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    };

    return (
        <>
            {/* ── Fixed 68px Left Vertical Sidebar (Hidden on Details Page) ── */}
            {!isDetailsPage && (
                <aside className="left-nav-sidebar" data-tauri-drag-region>
                    {/* Brand Logo - Anchored at Top */}
                    <div className="sidebar-brand">
                        <AppLogo size="md" />
                    </div>

                    {/* Nav Links - Vertically Centered in Middle */}
                    <nav className="sidebar-nav">
                        <Tooltip content="Home" side="right" offset={12}>
                            <Link
                                to="/"
                                className={`sidebar-link ${isActive('/') ? 'active' : ''}`}
                                onClick={() => handleNavClick('/')}
                                onMouseEnter={() => preloadRoute('/')}
                                onFocus={() => preloadRoute('/')}
                            >
                                <HomeNavIcon size={NAV_ICON_SIZE} />
                            </Link>
                        </Tooltip>
                        <Tooltip content="Movies" side="right" offset={12}>
                            <Link
                                to="/movies"
                                className={`sidebar-link ${isActive('/movies') ? 'active' : ''}`}
                                onClick={() => handleNavClick('/movies')}
                                onMouseEnter={() => preloadRoute('/movies')}
                                onFocus={() => preloadRoute('/movies')}
                            >
                                <Clapperboard size={NAV_ICON_SIZE} strokeWidth={1.8} />
                            </Link>
                        </Tooltip>
                        <Tooltip content="TV Shows" side="right" offset={12}>
                            <Link
                                to="/tv-shows"
                                className={`sidebar-link ${isActive('/tv-shows') ? 'active' : ''}`}
                                onClick={() => handleNavClick('/tv-shows')}
                                onMouseEnter={() => preloadRoute('/tv-shows')}
                                onFocus={() => preloadRoute('/tv-shows')}
                            >
                                <Tv size={NAV_ICON_SIZE} strokeWidth={1.8} />
                            </Link>
                        </Tooltip>
                        <Tooltip content="Random" side="right" offset={12}>
                            <Link
                                to="/random"
                                className={`sidebar-link ${isActive('/random') ? 'active' : ''}`}
                                onClick={() => handleNavClick('/random')}
                            >
                                <Dices size={NAV_ICON_SIZE} strokeWidth={1.8} />
                            </Link>
                        </Tooltip>
                        <Tooltip content="Library" side="right" offset={12}>
                            <Link
                                to="/library"
                                className={`sidebar-link ${isActive('/library') ? 'active' : ''}`}
                                onClick={() => handleNavClick('/library')}
                            >
                                <LibraryBig size={NAV_ICON_SIZE} strokeWidth={1.8} />
                            </Link>
                        </Tooltip>
                        <Tooltip content="Addons" side="right" offset={12}>
                            <Link
                                to="/addons"
                                className={`sidebar-link ${isActive('/addons') ? 'active' : ''}`}
                                onClick={() => handleNavClick('/addons')}
                                onMouseEnter={() => preloadRoute('/addons')}
                                onFocus={() => preloadRoute('/addons')}
                            >
                                <AddonNavIcon size={NAV_ICON_SIZE} />
                            </Link>
                        </Tooltip>
                    </nav>

                    {/* Settings Icon - Anchored at Bottom */}
                    <div className="sidebar-bottom">
                        <Tooltip content="Settings" side="right" offset={12}>
                            <Link
                                to="/settings"
                                state={{ tab: 'profile' }}
                                className={`sidebar-link ${location.pathname === '/settings' && ((location.state as any)?.tab === 'profile' || !(location.state as any)?.tab) ? 'active' : ''}`}
                            >
                                <Settings size={NAV_ICON_SIZE} strokeWidth={1.8} />
                            </Link>
                        </Tooltip>
                    </div>
                </aside>
            )}

            {/* ── Top Bar with Window Drag Region & Solid Black Punchhole Pill ── */}
            <header className="left-nav-top-bar">
                <div className="left-nav-top-drag-region" data-tauri-drag-region />
                {isDetailsPage && (
                    <div className="left-nav-details-logo">
                        <AppLogo size="md" />
                    </div>
                )}
                <div className="left-nav-floating-pill">
                    <Tooltip content="Search" side="bottom" offset={8}>
                        <SearchButton onClick={onSearchClick} />
                    </Tooltip>
                    <Tooltip content="Profile" side="bottom" offset={8}>
                        <ProfileButton onClick={onUserClick} />
                    </Tooltip>
                    <WindowControls />
                </div>
            </header>
        </>
    );
}
