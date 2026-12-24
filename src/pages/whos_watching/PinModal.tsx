import React, { useState, useRef, useEffect, useCallback } from 'react';
import { X } from 'lucide-react';
import { ProfileAvatar } from '../../common_comps/profile_avatar/ProfileAvatar';
import { engineApi } from '@delulu/shell';
import { ProfileData } from './types';
import './PinModal.css';

interface PinModalProps {
    profile: ProfileData;
    onSuccess?: (profile: ProfileData) => void;
    onAuthorize?: (pin: string) => Promise<void>;
    onClose: () => void;
}

export const PinModal: React.FC<PinModalProps> = ({
    profile,
    onSuccess,
    onAuthorize,
    onClose,
}) => {
    const [pinDigits, setPinDigits] = useState<string[]>(['', '', '', '']);
    const [isShaking, setIsShaking] = useState<boolean>(false);
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [isLocked, setIsLocked] = useState<boolean>(false);
    const [errorMsg, setErrorMsg] = useState<string>('');
    const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

    const avatarSeed = profile.avatar_seed || profile.avatarSeed || profile.name;

    // Auto-focus first input on mount
    useEffect(() => {
        const timer = setTimeout(() => {
            inputRefs.current[0]?.focus();
        }, 60);
        return () => clearTimeout(timer);
    }, []);

    // Escape key listener to close modal
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                onClose();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [onClose]);

    const triggerShake = (msg: string) => {
        setIsShaking(true);
        setErrorMsg(msg);
        setPinDigits(['', '', '', '']);
        setTimeout(() => {
            setIsShaking(false);
            inputRefs.current[0]?.focus();
        }, 450);
    };

    const submitPin = useCallback(async (pin: string) => {
        if (isLoading || isLocked) return;
        setIsLoading(true);
        setErrorMsg('');

        try {
            if (onAuthorize) {
                await onAuthorize(pin);
                return;
            }
            const res = await engineApi.selectProfile(profile.id, pin);
            if (res && res.ok && res.profile) {
                onSuccess?.(res.profile);
            } else {
                triggerShake('Incorrect PIN. Try again.');
            }
        } catch (err: any) {
            const rawMsg = typeof err === 'string' ? err : (err?.message || 'Incorrect PIN');
            const lower = rawMsg.toLowerCase();
            if (lower.includes('too_many_attempts') || lower.includes('try again later') || lower.includes('too many')) {
                setIsLocked(true);
                setErrorMsg(rawMsg);
            } else if (lower.includes('wrong_pin') || lower.includes('incorrect')) {
                triggerShake('Incorrect PIN. Try again.');
            } else {
                triggerShake(rawMsg);
            }
        } finally {
            setIsLoading(false);
        }
    }, [isLoading, isLocked, profile.id, onSuccess]);

    const handleDigitChange = (index: number, val: string) => {
        if (isLoading) return;
        const clean = val.replace(/[^0-9]/g, '');
        if (!clean) {
            const next = [...pinDigits];
            next[index] = '';
            setPinDigits(next);
            setErrorMsg('');
            return;
        }

        const digit = clean.slice(-1);
        const next = [...pinDigits];
        next[index] = digit;
        setPinDigits(next);
        setErrorMsg('');

        if (index < 3) {
            inputRefs.current[index + 1]?.focus();
        }

        // When all 4 digits are entered, submit immediately
        if (next.every((d) => d !== '')) {
            submitPin(next.join(''));
        }
    };

    const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Backspace') {
            if (!pinDigits[index] && index > 0) {
                const next = [...pinDigits];
                next[index - 1] = '';
                setPinDigits(next);
                inputRefs.current[index - 1]?.focus();
            }
        } else if (e.key === 'ArrowLeft' && index > 0) {
            inputRefs.current[index - 1]?.focus();
        } else if (e.key === 'ArrowRight' && index < 3) {
            inputRefs.current[index + 1]?.focus();
        }
    };

    const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
        e.preventDefault();
        if (isLoading) return;
        const pasted = e.clipboardData.getData('text').replace(/[^0-9]/g, '').slice(0, 4);
        if (!pasted) return;

        const next = ['', '', '', ''];
        for (let i = 0; i < pasted.length; i++) {
            next[i] = pasted[i];
        }
        setPinDigits(next);
        setErrorMsg('');

        if (pasted.length === 4) {
            inputRefs.current[3]?.focus();
            submitPin(next.join(''));
        } else {
            const focusIdx = Math.min(pasted.length, 3);
            inputRefs.current[focusIdx]?.focus();
        }
    };

    return (
        <div className="pin-modal-overlay" onClick={onClose}>
            <div className="pin-modal-card" onClick={(e) => e.stopPropagation()}>
                <button
                    className="pin-close-btn"
                    onClick={onClose}
                    aria-label="Close"
                    type="button"
                >
                    <X size={16} />
                </button>

                {/* Top Header: Circle Avatar on Left, Profile Name on Right */}
                <div className="pin-profile-row">
                    <div className="pin-avatar-thumb">
                        <ProfileAvatar
                            seed={avatarSeed}
                            size={58}
                            className="pin-avatar-blobatar"
                        />
                    </div>
                    <h3 className="pin-profile-name">{profile.name}</h3>
                </div>

                {/* "Enter your pin" Label Row */}
                <div className="pin-label-row">
                    <span className="pin-input-label">Enter your 4-digit PIN</span>
                    {isLoading && <div className="pin-loading-inline" />}
                </div>

                {/* 4 PIN Boxes Row */}
                <div className={`pin-boxes-container ${isShaking ? 'shake' : ''}`}>
                    {[0, 1, 2, 3].map((idx) => (
                        <input
                            key={idx}
                            ref={(el) => {
                                inputRefs.current[idx] = el;
                            }}
                            type="password"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            maxLength={1}
                            className={`pin-box-input ${pinDigits[idx] ? 'filled' : ''} ${errorMsg ? 'error' : ''}`}
                            value={pinDigits[idx]}
                            onChange={(e) => handleDigitChange(idx, e.target.value)}
                            onKeyDown={(e) => handleKeyDown(idx, e)}
                            onPaste={handlePaste}
                            disabled={isLoading || isLocked}
                            autoComplete="off"
                        />
                    ))}
                </div>

                {errorMsg && <div className="pin-error-text">{errorMsg}</div>}
            </div>
        </div>
    );
};
