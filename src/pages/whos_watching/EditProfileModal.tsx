import React, { useState, useRef } from 'react';
import { Lock, Trash2, Shuffle } from 'lucide-react';
import { ProfileAvatar, isCustomAvatarUrl } from '../../common_comps/profile_avatar/ProfileAvatar';
import { PinModal } from './PinModal';
import { ProfileData } from './types';
import './WhosWatchingPage.css';

interface EditProfileModalProps {
    profile: ProfileData;
    canDelete: boolean;
    onSave: (data: { name: string; avatarSeed: string; currentPin?: string; newPin?: string; removePin?: boolean }) => Promise<void> | void;
    onDelete: (profileId: string, pin?: string) => Promise<void> | void;
    onClose: () => void;
}

export const EditProfileModal: React.FC<EditProfileModalProps> = ({
    profile,
    canDelete,
    onSave,
    onDelete,
    onClose,
}) => {
    const [name, setName] = useState<string>(profile.name);
    const [seedVariation, setSeedVariation] = useState<number>(0);
    const [pendingAction, setPendingAction] = useState<'confirm-delete' | 'pin-save' | 'pin-delete' | null>(null);
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [errorMsg, setErrorMsg] = useState<string>('');

    // PIN state
    const hadPin = !!(profile.has_pin || profile.hasPin);
    const [isPinEnabled, setIsPinEnabled] = useState<boolean>(hadPin);
    const [pinDigits, setPinDigits] = useState<string[]>(['', '', '', '']);
    const pinInputRefs = useRef<(HTMLInputElement | null)[]>([]);

    // Avatar seed computation
    const currentAvatarSeed = profile.avatar_seed || profile.avatarSeed || profile.name;
    const [customAvatarUrl, setCustomAvatarUrl] = useState<string>(
        isCustomAvatarUrl(currentAvatarSeed) ? currentAvatarSeed : ''
    );
    const trimmedCustomUrl = customAvatarUrl.trim();
    const liveSeed = trimmedCustomUrl
        ? trimmedCustomUrl
        : seedVariation > 0
          ? `${name.trim() || profile.name}_${seedVariation}`
          : (name.trim() !== profile.name ? name.trim() : currentAvatarSeed);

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

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const trimmed = name.trim();
        if (!trimmed || isLoading) return;

        const pinString = pinDigits.join('');
        const willSetNewPin = !hadPin && isPinEnabled && pinString.length === 4;
        if (!hadPin && isPinEnabled && pinString.length !== 4) {
            setErrorMsg('Enter all 4 digits for PIN');
            return;
        }

        if (hadPin) {
            setErrorMsg('');
            setPendingAction('pin-save');
            return;
        }

        const willRemovePin = hadPin && !isPinEnabled;

        setIsLoading(true);
        setErrorMsg('');
        try {
            await onSave({
                name: trimmed,
                avatarSeed: liveSeed || trimmed,
                newPin: willSetNewPin ? pinString : undefined,
                removePin: willRemovePin,
            });
            onClose();
        } catch (err: any) {
            setErrorMsg(typeof err === 'string' ? err : (err?.message || 'Failed to update profile'));
        } finally {
            setIsLoading(false);
        }
    };

    const handleDeleteClick = () => {
        if (!canDelete || isLoading) return;
        setErrorMsg('');
        setPendingAction('confirm-delete');
    };

    const executeDelete = async (pin?: string) => {
        setIsLoading(true);
        setErrorMsg('');
        try {
            await onDelete(profile.id, pin);
            onClose();
        } catch (err: any) {
            setErrorMsg(typeof err === 'string' ? err : (err?.message || 'Failed to delete profile'));
            throw err;
        } finally {
            setIsLoading(false);
        }
    };

    const enteredPinLength = pinDigits.join('').length;
    const canSubmit = name.trim().length > 0 && (hadPin || !isPinEnabled || enteredPinLength === 4);

    return (
        <div className="add-modal-overlay" onClick={onClose}>
            <div className="add-modal-card" onClick={(e) => e.stopPropagation()}>
                <div className="add-modal-header">
                    <h3 className="add-modal-title">Edit Profile</h3>
                </div>

                <form onSubmit={handleSubmit} className="add-modal-form">
                    {/* Profile Circle with Live Blobatar */}
                    <div className="create-avatar-wrapper">
                        <div className="create-avatar-circle has-avatar">
                            <ProfileAvatar
                                seed={liveSeed || 'profile'}
                                size={104}
                                className="create-blobatar-preview"
                            />
                        </div>

                        <button
                            type="button"
                            className="randomize-avatar-btn"
                            onClick={() => {
                                setCustomAvatarUrl('');
                                setSeedVariation((prev) => prev + 1);
                            }}
                            title="Generate another avatar variation"
                        >
                            <Shuffle size={13} />
                            <span>Shuffle style</span>
                        </button>
                    </div>

                    <input
                        type="text"
                        className="add-modal-input"
                        placeholder="Profile Name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        autoFocus
                        maxLength={24}
                    />

                    <input
                        type="url"
                        className="add-modal-input"
                        placeholder="Custom Avatar URL (optional https://...)"
                        value={customAvatarUrl}
                        onChange={(e) => setCustomAvatarUrl(e.target.value)}
                        maxLength={512}
                    />

                    {/* 4-digit PIN setup section (only show digit boxes when adding a new PIN) */}
                    {!isPinEnabled ? (
                        <button
                            type="button"
                            className="set-pin-toggle-btn"
                            onClick={() => {
                                setIsPinEnabled(true);
                                setTimeout(() => pinInputRefs.current[0]?.focus(), 60);
                            }}
                        >
                            <Lock size={14} />
                            <span>Set 4-digit PIN (Optional)</span>
                        </button>
                    ) : hadPin ? (
                        <div className="pin-setup-section" style={{ padding: '10px 14px' }}>
                            <div className="pin-setup-header" style={{ marginBottom: 0 }}>
                                <span className="pin-setup-label">
                                    <Lock size={13} /> PIN Protected
                                </span>
                                <button
                                    type="button"
                                    className="pin-remove-btn"
                                    onClick={() => setIsPinEnabled(false)}
                                >
                                    Remove PIN
                                </button>
                            </div>
                        </div>
                    ) : (
                        <div className="pin-setup-section">
                            <div className="pin-setup-header">
                                <span className="pin-setup-label">
                                    <Lock size={13} /> 4-Digit Profile PIN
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
                        <div style={{ color: '#ff7b72', fontSize: '0.82rem', textAlign: 'center', marginBottom: 14 }}>
                            {errorMsg}
                        </div>
                    )}

                    <div className="edit-modal-actions">
                        <button
                            type="button"
                            className="btn-delete-profile"
                            onClick={handleDeleteClick}
                            disabled={!canDelete || isLoading}
                            title={!canDelete ? 'Cannot delete root or only remaining profile' : undefined}
                        >
                            <Trash2 size={14} />
                            <span>Delete</span>
                        </button>

                        <div className="edit-modal-right-actions">
                            <button
                                type="button"
                                className="btn-secondary"
                                onClick={onClose}
                                disabled={isLoading}
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                className="btn-primary"
                                disabled={!canSubmit || isLoading}
                            >
                                {isLoading ? 'Saving...' : 'Save'}
                            </button>
                        </div>
                    </div>
                </form>
            </div>

            {pendingAction === 'confirm-delete' && (
                <div className="add-modal-overlay" onClick={() => setPendingAction(null)}>
                    <div className="add-modal-card" style={{ maxWidth: 340 }} onClick={(e) => e.stopPropagation()}>
                        <div className="add-modal-header">
                            <h3 className="add-modal-title">Delete Profile?</h3>
                        </div>
                        <p style={{ color: 'rgba(255,255,255,0.68)', fontSize: '0.88rem', textAlign: 'center', margin: '0 0 20px' }}>
                            This will permanently remove <strong>{profile.name}</strong>.
                        </p>
                        <div className="add-modal-actions" style={{ justifyContent: 'center' }}>
                            <button
                                type="button"
                                className="btn-secondary"
                                onClick={() => setPendingAction(null)}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                className="btn-primary"
                                style={{ background: '#ef4444', color: '#ffffff' }}
                                onClick={() => {
                                    if (hadPin) {
                                        setPendingAction('pin-delete');
                                    } else {
                                        setPendingAction(null);
                                        void executeDelete();
                                    }
                                }}
                            >
                                Yes, Delete
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {(pendingAction === 'pin-save' || pendingAction === 'pin-delete') && (
                <PinModal
                    profile={profile}
                    onClose={() => setPendingAction(null)}
                    onAuthorize={async (pin) => {
                        if (pendingAction === 'pin-delete') {
                            await executeDelete(pin);
                        } else {
                            await onSave({
                                name: name.trim(),
                                avatarSeed: liveSeed || name.trim(),
                                currentPin: pin,
                                removePin: hadPin && !isPinEnabled,
                            });
                            onClose();
                        }
                    }}
                />
            )}
        </div>
    );
};
