import { useRef, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ProfileAvatar } from '../../../common_comps/profile_avatar/ProfileAvatar';
import { LibraryBig } from 'lucide-react';
import { engineApi } from '@delulu/shell';
import { useActiveProfileStore } from '../../../store/useActiveProfileStore';
import { useAccountStore } from '../../../store/useAccountStore';
import { AddonNavIcon } from './AddonNavIcon';
import './UserDropdown.css';

interface UserDropdownProps {
    isOpen: boolean;
    onClose: () => void;
}

export function UserDropdown({ isOpen, onClose }: UserDropdownProps) {
    const dropdownRef = useRef<HTMLDivElement>(null);
    const navigate = useNavigate();

    const activeProfile = useActiveProfileStore((state) => state.activeProfile);
    const clearActiveProfile = useActiveProfileStore((state) => state.clearActiveProfile);
    const switchToLogin = useActiveProfileStore((state) => state.switchToLogin);

    const [isLoggingOut, setIsLoggingOut] = useState(false);
    const [logoutError, setLogoutError] = useState<string | null>(null);

    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            const target = e.target as HTMLElement | null;
            if (target?.closest('[data-profile-btn]') || target?.closest('.profile-nav-btn')) {
                return;
            }
            if (dropdownRef.current && !dropdownRef.current.contains(target as Node)) {
                onClose();
            }
        };

        if (isOpen) {
            document.addEventListener('mousedown', handleClickOutside);
        }
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [isOpen, onClose]);

    const handleGoToSettings = () => {
        navigate('/settings');
        onClose();
    };

    const handleGoToLibrary = () => {
        navigate('/library');
        onClose();
    };

    const handleGoToAddons = () => {
        navigate('/addons');
        onClose();
    };

    const handleSwitchProfile = async () => {
        if (activeProfile?.id) {
            try {
                await engineApi.releaseProfile(activeProfile.id);
            } catch (err) {
                console.warn('[UserDropdown] releaseProfile error:', err);
            }
        }
        clearActiveProfile();
        onClose();
    };

    const handleLogoutFromAccount = async () => {
        if (isLoggingOut) return;
        setIsLoggingOut(true);
        setLogoutError(null);
        try {
            await engineApi.logoutAccount();
            useAccountStore.getState().clearAccount();
            clearActiveProfile();
            switchToLogin();
            onClose();
        } catch (err) {
            console.error('[UserDropdown] logoutAccount error:', err);
            const msg = typeof err === 'string' ? err : (err instanceof Error ? err.message : 'Logout failed. Please try again.');
            setLogoutError(msg);
        } finally {
            setIsLoggingOut(false);
        }
    };

    if (!isOpen) return null;

    const displayName = activeProfile?.name || 'User';
    const avatarSeed = activeProfile?.avatar_seed || activeProfile?.avatarSeed || activeProfile?.name || 'profile';

    return (
        <div className="user-dropdown" ref={dropdownRef}>
            <div className="user-dropdown-header">
                <div className="user-dropdown-avatar">
                    <ProfileAvatar
                        seed={avatarSeed}
                        size={54}
                        className="user-dropdown-blobatar"
                    />
                </div>
                <div className="user-dropdown-info" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
                    <p className="user-dropdown-name" style={{ margin: 0, fontWeight: 600 }}>{displayName}</p>
                </div>
            </div>

            <div className="user-dropdown-menu">
                <button className="user-dropdown-item" onClick={handleGoToLibrary}>
                    <LibraryBig size={18} strokeWidth={2} className="user-dropdown-icon" />
                    Library
                </button>
                <button className="user-dropdown-item" onClick={handleGoToAddons}>
                    <AddonNavIcon size={18} strokeWidth={2} className="user-dropdown-icon" />
                    Addons
                </button>
                <button className="user-dropdown-item" onClick={handleGoToSettings}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="user-dropdown-icon">
                        <circle cx="12" cy="12" r="3" />
                        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
                    </svg>
                    Settings
                </button>

                <div className="user-dropdown-divider" />

                <button className="user-dropdown-item" onClick={handleSwitchProfile}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="user-dropdown-icon">
                        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                        <circle cx="9" cy="7" r="4" />
                        <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                    </svg>
                    Switch Profile
                </button>

                <button
                    className="user-dropdown-item user-dropdown-signout"
                    onClick={handleLogoutFromAccount}
                    disabled={isLoggingOut}
                >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="user-dropdown-icon">
                        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                        <polyline points="16 17 21 12 16 7" />
                        <line x1="21" y1="12" x2="9" y2="12" />
                    </svg>
                    {isLoggingOut ? 'Signing out...' : 'Sign out'}
                </button>
                {logoutError && (
                    <div style={{ color: '#ef4444', fontSize: '11px', padding: '6px 16px', wordBreak: 'break-word' }}>
                        {logoutError}
                    </div>
                )}
            </div>
        </div>
    );
}
