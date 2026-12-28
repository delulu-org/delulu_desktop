import React, { useState, useEffect } from 'react';
import { open as openExternalUrl } from '@tauri-apps/plugin-shell';
import { ProfileAvatar } from '../../../common_comps/profile_avatar/ProfileAvatar';
import { useActiveProfileStore } from '../../../store/useActiveProfileStore';
import { useAccountStore } from '../../../store/useAccountStore';
import { useSettingsStore } from '../../../store/useSettingsStore';
import { engineApi } from '@delulu/shell';
import { ToggleSwitch } from '../common/ToggleSwitch';
import './GeneralTab.css';

export const GeneralTab: React.FC = () => {
    const activeProfile = useActiveProfileStore((state) => state.activeProfile);
    const clearActiveProfile = useActiveProfileStore((state) => state.clearActiveProfile);
    const switchToLogin = useActiveProfileStore((state) => state.switchToLogin);

    const accountInfo = useAccountStore((state) => state.account);
    const discordActivity = useSettingsStore((state) => state.preferences.show_discord_activity);
    const updateProfilePreference = useSettingsStore((state) => state.updateProfilePreference);
    const [isLoggingOut, setIsLoggingOut] = useState(false);
    const [logoutError, setLogoutError] = useState<string | null>(null);

    useEffect(() => {
        useAccountStore.getState().fetchAccount().catch((err) => {
            console.warn('[GeneralTab] Could not refresh account info:', err);
        });
    }, []);

    const handleSwitchProfile = async () => {
        if (activeProfile?.id) {
            try {
                await engineApi.releaseProfile(activeProfile.id);
            } catch (err) {
                console.warn('[GeneralTab] releaseProfile error:', err);
            }
        }
        clearActiveProfile();
    };

    const handleLogout = async () => {
        if (isLoggingOut) return;
        setIsLoggingOut(true);
        setLogoutError(null);
        try {
            await engineApi.logoutAccount();
            useAccountStore.getState().clearAccount();
            clearActiveProfile();
            switchToLogin();
        } catch (err) {
            console.error('[GeneralTab] Logout error:', err);
            const msg = typeof err === 'string' ? err : (err instanceof Error ? err.message : 'Sign out failed. Please try again.');
            setLogoutError(msg);
        } finally {
            setIsLoggingOut(false);
        }
    };

    const avatarSeed = activeProfile?.avatar_seed || activeProfile?.avatarSeed || activeProfile?.name || 'profile';
    const displayName = activeProfile?.name || accountInfo?.display_name || 'User';

    const isCloudAccount = accountInfo?.account_type === 'cloud';
    const accountTypeLabel = isCloudAccount
        ? (accountInfo?.email || 'Connected Account')
        : 'Local Account';

    return (
        <div className="general-tab-content">
            {/* 1. Real Profile Banner */}
            <div className="general-profile-banner">
                <div className="general-avatar-circle" title={displayName}>
                    <ProfileAvatar
                        seed={avatarSeed}
                        size={80}
                        className="general-avatar-img"
                    />
                </div>

                <div className="general-profile-info">
                    <span className="general-profile-name">{displayName}</span>
                    <span className="general-account-tag">{accountTypeLabel}</span>
                    <div className="general-profile-actions">
                        <button
                            type="button"
                            className="general-action-btn general-btn-switch"
                            onClick={handleSwitchProfile}
                        >
                            Switch profile
                        </button>
                        <button
                            type="button"
                            className={`general-action-btn general-btn-auth ${isCloudAccount ? 'is-signout' : ''}`}
                            disabled={isLoggingOut}
                            onClick={isCloudAccount ? handleLogout : switchToLogin}
                        >
                            {isLoggingOut ? 'Signing out...' : (isCloudAccount ? 'Sign out' : 'Log in / Sign up')}
                        </button>
                        {isCloudAccount && (
                            <button
                                type="button"
                                className="general-action-btn general-btn-auth is-signout"
                                onClick={() => {
                                    void openExternalUrl('https://delusion.tech/support#delete-account');
                                }}
                            >
                                Delete account
                            </button>
                        )}
                    </div>
                    {logoutError && (
                        <span style={{ color: '#ef4444', fontSize: '12px', marginTop: '6px' }}>
                            {logoutError}
                        </span>
                    )}
                </div>
            </div>

            <div className="general-divider" />

            {/* 2. Discord Rich Presence Section */}
            <div className="general-group">
                <div className="general-group-header">
                    <svg
                        className="general-group-icon"
                        viewBox="0 0 24 24"
                        width="16"
                        height="16"
                        fill="#ffffff"
                        aria-hidden="true"
                    >
                        <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.929 1.793 8.18 1.793 12.061 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.894.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
                    </svg>
                    <h3 className="general-group-title">Discord Rich Presence</h3>
                </div>
                <div className="general-setting-inline-row">
                    <span className="general-setting-label">
                        Show what you're watching on Discord
                    </span>
                    <ToggleSwitch
                        checked={discordActivity}
                        onChange={(checked) => void updateProfilePreference('show_discord_activity', checked)}
                        ariaLabel="Show what you're watching on Discord"
                    />
                </div>
            </div>
        </div>
    );
};
