import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Lock, Plus, Edit2, Shuffle, User, ArrowRightLeft, X } from 'lucide-react';
import { ProfileAvatar, isCustomAvatarUrl } from '../../common_comps/profile_avatar/ProfileAvatar';
import { useActiveProfileStore } from '../../store/useActiveProfileStore';
import { useAccountStore } from '../../store/useAccountStore';
import { showToast } from '../../components/toast';
import { engineApi } from '@delulu/shell';
import { PinModal } from './PinModal';
import { EditProfileModal } from './EditProfileModal';
import { ProfileData } from './types';
import './WhosWatchingPage.css';

export const WhosWatchingPage: React.FC = () => {
    const setActiveProfile = useActiveProfileStore((state) => state.setActiveProfile);
    const sessionExpiredReason = useActiveProfileStore((state) => state.sessionExpiredReason);
    const clearSessionExpiredReason = useActiveProfileStore((state) => state.clearSessionExpiredReason);
    const [profiles, setProfiles] = useState<ProfileData[]>([]);
    const [isLoading, setIsLoading] = useState<boolean>(true);
    const [selectedPinProfile, setSelectedPinProfile] = useState<ProfileData | null>(null);
    const [editingProfile, setEditingProfile] = useState<ProfileData | null>(null);
    const [isManageMode, setIsManageMode] = useState<boolean>(false);
    const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
    const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
    const [errorMsg, setErrorMsg] = useState<string>('');

    // Add Profile Form Inputs
    const [newProfileName, setNewProfileName] = useState<string>('');
    const [customAvatarUrl, setCustomAvatarUrl] = useState<string>('');
    const [seedVariation, setSeedVariation] = useState<number>(0);
    const [isPinEnabled, setIsPinEnabled] = useState<boolean>(false);
    const [pinDigits, setPinDigits] = useState<string[]>(['', '', '', '']);
    const pinInputRefs = useRef<(HTMLInputElement | null)[]>([]);

    const trimmedCustomUrl = customAvatarUrl.trim();
    const hasValidCustomUrl = isCustomAvatarUrl(trimmedCustomUrl);
    const isInvalidCustomUrl = trimmedCustomUrl.length > 0 && !hasValidCustomUrl;
    const liveSeed = hasValidCustomUrl
        ? trimmedCustomUrl
        : newProfileName.trim()
          ? (seedVariation > 0 ? `${newProfileName.trim()}_${seedVariation}` : newProfileName.trim())
          : '';

    // Fetch real profile list from Delulu Core via Rust bridge
    const isMountedRef = useRef(true);

    const fetchProfiles = useCallback(async () => {
        try {
            const res = await engineApi.listProfiles();
            if (isMountedRef.current && res && res.ok && Array.isArray(res.profiles)) {
                setProfiles(res.profiles);
            }
        } catch (err: any) {
            if (isMountedRef.current) {
                console.error('[WhosWatching] Failed to load profiles from Delulu Core:', err);
                setErrorMsg(typeof err === 'string' ? err : 'Failed to connect to Delulu Core');
            }
        } finally {
            if (isMountedRef.current) {
                setIsLoading(false);
            }
        }
    }, []);

    useEffect(() => {
        isMountedRef.current = true;
        fetchProfiles();
        return () => {
            isMountedRef.current = false;
        };
    }, [fetchProfiles]);

    const handleProfileClick = async (profile: ProfileData) => {
        if (isManageMode) {
            setEditingProfile(profile);
            return;
        }

        // If profile is PIN-protected, open the secure PinModal
        if (profile.has_pin || profile.hasPin) {
            setSelectedPinProfile(profile);
            return;
        }

        // Otherwise select directly via Rust bridge
        try {
            clearSessionExpiredReason();
            const res = await engineApi.selectProfile(profile.id);
            if (res && res.ok && res.profile) {
                setActiveProfile(res.profile);
            }
        } catch (err: any) {
            console.error('[WhosWatching] Select profile failed:', err);
            const raw = typeof err === 'string' ? err : (err?.message || 'Failed to select profile');
            showToast(raw, { variant: 'error', durationMs: 3500 });
        }
    };

    const handlePinSuccess = (profile: ProfileData) => {
        setSelectedPinProfile(null);
        setActiveProfile(profile);
    };

    const handleSaveProfile = async (data: {
        name: string;
        avatarSeed: string;
        currentPin?: string;
        newPin?: string;
        removePin?: boolean;
    }) => {
        if (!editingProfile) return;

        // 1. Update name or avatar if modified
        const currentAvatarSeed = editingProfile.avatar_seed || editingProfile.avatarSeed;
        if (data.name !== editingProfile.name || data.avatarSeed !== currentAvatarSeed) {
            await engineApi.updateProfile(editingProfile.id, data.name, data.avatarSeed, data.currentPin);
        }

        // 2. Set or remove PIN if modified
        if (data.removePin) {
            await engineApi.setProfilePin(editingProfile.id, undefined, data.currentPin);
        } else if (data.newPin) {
            await engineApi.setProfilePin(editingProfile.id, data.newPin, data.currentPin);
        }

        await fetchProfiles();
        setEditingProfile(null);
    };

    const handleDeleteProfile = async (profileId: string, pin?: string) => {
        await engineApi.deleteProfile(profileId, pin);
        await fetchProfiles();
        setEditingProfile(null);
    };

    const resetAddModal = () => {
        setNewProfileName('');
        setCustomAvatarUrl('');
        setIsPinEnabled(false);
        setPinDigits(['', '', '', '']);
        setSeedVariation(0);
        setErrorMsg('');
        setIsAddModalOpen(false);
    };

    const handleDigitChange = (index: number, val: string) => {
        const clean = val.replace(/[^0-9]/g, '');
        if (!clean) {
            const next = [...pinDigits];
            next[index] = '';
            setPinDigits(next);
            return;
        }
        const digit = clean.slice(-1);
        const next = [...pinDigits];
        next[index] = digit;
        setPinDigits(next);

        // Auto focus next box
        if (index < 3) {
            pinInputRefs.current[index + 1]?.focus();
        }
    };

    const handleDigitKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Backspace' && !pinDigits[index] && index > 0) {
            pinInputRefs.current[index - 1]?.focus();
        }
    };

    const handlePinPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
        e.preventDefault();
        const pasted = e.clipboardData.getData('text').replace(/[^0-9]/g, '').slice(0, 4);
        if (!pasted) return;
        const next = ['', '', '', ''];
        for (let i = 0; i < pasted.length; i++) {
            next[i] = pasted[i];
        }
        setPinDigits(next);
        const focusIdx = Math.min(pasted.length, 3);
        pinInputRefs.current[focusIdx]?.focus();
    };

    const handleCreateProfile = async (e: React.FormEvent) => {
        e.preventDefault();
        const trimmed = newProfileName.trim();
        if (!trimmed || isSubmitting) return;

        const pinString = pinDigits.join('');
        if (isPinEnabled && pinString.length !== 4) return;

        setIsSubmitting(true);
        setErrorMsg('');
        try {
            await engineApi.createProfile(
                trimmed,
                liveSeed || trimmed,
                isPinEnabled ? pinString : undefined
            );
            await fetchProfiles();
            resetAddModal();
        } catch (err: any) {
            const raw = typeof err === 'string' ? err : (err?.message || 'Failed to create profile');
            setErrorMsg(raw);
        } finally {
            setIsSubmitting(false);
        }
    };

    const enteredPinLength = pinDigits.join('').length;
    const canSubmit =
        newProfileName.trim().length > 0 &&
        !isInvalidCustomUrl &&
        (!isPinEnabled || enteredPinLength === 4);

    return (
        <div className="whos-watching-viewport">
            {/* Center Content */}
            <main className="whos-watching-center">
                <div className="whos-watching-heading-group">
                    <h1 className="whos-watching-title">
                        {isManageMode ? 'Manage Profiles' : "Who's watching?"}
                    </h1>
                </div>

                {sessionExpiredReason && (
                    <div
                        role="alert"
                        style={{
                            color: '#ff7b72',
                            fontSize: '0.86rem',
                            textAlign: 'center',
                            marginBottom: 18,
                            maxWidth: 420,
                        }}
                    >
                        {sessionExpiredReason}
                    </div>
                )}

                {isLoading && profiles.length === 0 ? (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 200 }}>
                        <div
                            style={{
                                width: 34,
                                height: 34,
                                border: '3px solid rgba(255, 255, 255, 0.1)',
                                borderTopColor: '#3b82f6',
                                borderRadius: '50%',
                                animation: 'spin 0.8s linear infinite',
                            }}
                        />
                    </div>
                ) : (
                    <div className="whos-watching-grid">
                        {profiles.map((profile) => {
                            const avatarSeed = profile.avatar_seed || profile.avatarSeed || profile.name;

                            return (
                                <button
                                    key={profile.id}
                                    className="profile-card"
                                    onClick={() => handleProfileClick(profile)}
                                    type="button"
                                    aria-label={`Select profile ${profile.name}`}
                                >
                                    <div className="profile-avatar-box">
                                        <ProfileAvatar
                                            seed={avatarSeed}
                                            size={168}
                                            className="profile-blobatar"
                                        />

                                        {isManageMode && (
                                            <div className="manage-overlay-badge">
                                                <Edit2 size={26} strokeWidth={2} />
                                            </div>
                                        )}
                                    </div>
                                    <span className="profile-name">{profile.name}</span>
                                </button>
                            );
                        })}

                        {/* Add Profile Tile (Max 5 profiles enforced by Delulu Core) */}
                        {!isManageMode && profiles.length < 5 && (
                            <button
                                className="profile-card add-profile-card"
                                onClick={() => setIsAddModalOpen(true)}
                                type="button"
                                aria-label="Add Profile"
                            >
                                <div className="add-profile-container">
                                    <div className="add-profile-box">
                                        <Plus size={30} strokeWidth={2} />
                                    </div>
                                </div>
                                <span className="profile-name">Add Profile</span>
                            </button>
                        )}
                    </div>
                )}
            </main>

            {/* Footer with Manage Profiles Button */}
            <footer className="whos-watching-footer">
                <button
                    className={`manage-profiles-btn ${isManageMode ? 'active' : ''}`}
                    onClick={() => setIsManageMode(!isManageMode)}
                    type="button"
                >
                    {isManageMode ? 'Done' : 'Manage Profiles'}
                </button>
            </footer>

            <button
                className="switch-account-corner-btn"
                onClick={async () => {
                    try {
                        await engineApi.logoutAccount();
                    } catch (err) {
                        console.warn('[WhosWatching] logoutAccount failed, continuing to login:', err);
                    }
                    useAccountStore.getState().clearAccount();
                    useActiveProfileStore.getState().clearActiveProfile();
                    useActiveProfileStore.getState().setIsLoginMode(true);
                }}
                type="button"
            >
                <ArrowRightLeft size={14} />
                <span>Switch Account</span>
            </button>

            {/* PIN Entry Modal */}
            {selectedPinProfile && (
                <PinModal
                    profile={selectedPinProfile}
                    onSuccess={handlePinSuccess}
                    onClose={() => setSelectedPinProfile(null)}
                />
            )}

            {/* Edit Profile Modal (Manage Profiles mode) */}
            {editingProfile && (
                <EditProfileModal
                    profile={editingProfile}
                    canDelete={!editingProfile.is_root && profiles.length > 1}
                    onSave={handleSaveProfile}
                    onDelete={handleDeleteProfile}
                    onClose={() => setEditingProfile(null)}
                />
            )}

            {/* Add Profile Modal */}
            {isAddModalOpen && (
                <div className="add-modal-overlay" onClick={resetAddModal}>
                    <div className="add-modal-card" onClick={(e) => e.stopPropagation()}>
                        <div className="add-modal-header">
                            <h3 className="add-modal-title">Create Profile</h3>
                            <button
                                type="button"
                                className="modal-close-icon-btn"
                                onClick={resetAddModal}
                                aria-label="Close"
                            >
                                <X size={16} />
                            </button>
                        </div>

                        <form onSubmit={handleCreateProfile} className="add-modal-form">
                            <div className="modal-identity-row">
                                <div className="modal-avatar-wrap">
                                    <div className={`create-avatar-circle ${liveSeed ? 'has-avatar' : ''}`}>
                                        {liveSeed ? (
                                            <ProfileAvatar
                                                seed={liveSeed}
                                                size={64}
                                                className="create-blobatar-preview"
                                            />
                                        ) : (
                                            <span className="create-avatar-placeholder">
                                                <User size={24} strokeWidth={1.6} />
                                            </span>
                                        )}
                                    </div>

                                    {newProfileName.trim() && !hasValidCustomUrl && (
                                        <button
                                            type="button"
                                            className="modal-shuffle-badge"
                                            onClick={() => setSeedVariation((prev) => prev + 1)}
                                            title="Shuffle style"
                                        >
                                            <Shuffle size={12} />
                                        </button>
                                    )}
                                </div>

                                <div className="modal-identity-input-col">
                                    <label className="modal-field-label">Name</label>
                                    <input
                                        type="text"
                                        className="modal-underline-input"
                                        placeholder="e.g. Ada"
                                        value={newProfileName}
                                        onChange={(e) => setNewProfileName(e.target.value)}
                                        autoFocus
                                        maxLength={24}
                                        required
                                    />
                                </div>
                            </div>

                            <label className="modal-field-label">Avatar URL (optional)</label>
                            <input
                                type="url"
                                className="modal-underline-input"
                                placeholder="https://..."
                                value={customAvatarUrl}
                                onChange={(e) => setCustomAvatarUrl(e.target.value)}
                                maxLength={512}
                            />
                            {isInvalidCustomUrl && (
                                <span className="modal-url-hint">Must start with https://</span>
                            )}

                            {/* 4-digit PIN setup section */}
                            {!isPinEnabled ? (
                                <button
                                    type="button"
                                    className="modal-pin-toggle-row"
                                    onClick={() => {
                                        setIsPinEnabled(true);
                                        setTimeout(() => pinInputRefs.current[0]?.focus(), 60);
                                    }}
                                >
                                    <span className="modal-pin-toggle-left">
                                        <Lock size={14} />
                                        <span>4-digit PIN</span>
                                    </span>
                                    <span className="modal-pin-toggle-tag">Optional</span>
                                </button>
                            ) : (
                                <div className="pin-setup-section">
                                    <div className="pin-setup-header">
                                        <span className="pin-setup-label">
                                            <Lock size={13} /> Set 4-Digit Profile PIN
                                        </span>
                                        <button
                                            type="button"
                                            className="pin-remove-btn"
                                            onClick={() => {
                                                setIsPinEnabled(false);
                                                setPinDigits(['', '', '', '']);
                                            }}
                                        >
                                            Remove PIN
                                        </button>
                                    </div>
                                    <div className="pin-setup-inputs">
                                        {[0, 1, 2, 3].map((idx) => (
                                            <input
                                                key={idx}
                                                ref={(el) => {
                                                    pinInputRefs.current[idx] = el;
                                                }}
                                                type="password"
                                                inputMode="numeric"
                                                pattern="[0-9]*"
                                                maxLength={1}
                                                className={`pin-setup-digit ${pinDigits[idx] ? 'filled' : ''}`}
                                                value={pinDigits[idx]}
                                                onChange={(e) => handleDigitChange(idx, e.target.value)}
                                                onKeyDown={(e) => handleDigitKeyDown(idx, e)}
                                                onPaste={handlePinPaste}
                                            />
                                        ))}
                                    </div>
                                    {isPinEnabled && enteredPinLength > 0 && enteredPinLength < 4 && (
                                        <span className="pin-setup-hint">Enter all 4 digits</span>
                                    )}
                                </div>
                            )}

                            {errorMsg && (
                                <div style={{ color: '#ff7b72', fontSize: '0.82rem', textAlign: 'center', marginBottom: 12 }}>
                                    {errorMsg}
                                </div>
                            )}

                            <div className="add-modal-actions">
                                <button
                                    type="button"
                                    className="btn-secondary"
                                    onClick={resetAddModal}
                                    disabled={isSubmitting}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="btn-primary"
                                    disabled={!canSubmit || isSubmitting}
                                >
                                    {isSubmitting ? 'Creating...' : 'Create Profile'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};
