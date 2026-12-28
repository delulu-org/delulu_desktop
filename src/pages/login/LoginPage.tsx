import React, { useState, useRef, useEffect } from 'react';
import { Eye, EyeOff, Lock, Shuffle, ArrowLeft } from 'lucide-react';
import { ProfileAvatar, isCustomAvatarUrl } from '../../common_comps/profile_avatar/ProfileAvatar';
import { open as openUrl } from '@tauri-apps/plugin-shell';
import { engineApi, type CoreProfile } from '@delulu/shell';
import { useAuthCallbackStore } from '../../store/useAuthCallbackStore';
import { showToast } from '../../components/toast';
import githubIcon from '../../assets/svg/github.svg';
import googleIcon from '../../assets/svg/google.svg';
import './LoginPage.css';

interface LoginPageProps {
    onSuccess?: (profile?: CoreProfile) => void;
    onContinueLocal?: () => void;
}

type AuthViewMode = 'login' | 'signup' | 'create-profile';

export const LoginPage: React.FC<LoginPageProps> = ({ onSuccess, onContinueLocal }) => {
    const [viewMode, setViewMode] = useState<AuthViewMode>('login');
    const [showPassword, setShowPassword] = useState<boolean>(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState<boolean>(false);

    // Auth Form Inputs
    const [email, setEmail] = useState<string>('');
    const [password, setPassword] = useState<string>('');
    const [confirmPassword, setConfirmPassword] = useState<string>('');
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [infoMsg, setInfoMsg] = useState<string>('');

    // Consume auth callbacks routed through the shell-level store.
    // The listener + buffering live in the App root (route-independent): callbacks
    // can arrive from OAuth providers or confirmation links at any page state,
    // so the login page must not own the subscription — it only reacts to payloads.
    const pendingCallback = useAuthCallbackStore((state) => state.callback);
    const clearPendingCallback = useAuthCallbackStore((state) => state.clearCallback);
    const processedRef = useRef<string | null>(null);

    useEffect(() => {
        if (!pendingCallback) return;
        if (processedRef.current === pendingCallback.raw_url) return;
        processedRef.current = pendingCallback.raw_url;
        clearPendingCallback();

        setIsLoading(true);
        setInfoMsg('');
        (async () => {
            try {
                const res = await engineApi.cloudCallback({
                    url: pendingCallback.raw_url,
                    code: pendingCallback.code ?? undefined,
                    state: pendingCallback.state ?? undefined,
                    token_hash: pendingCallback.token_hash ?? undefined,
                    type: pendingCallback.type ?? undefined,
                });
                if (res && res.setup_complete) {
                    if (onSuccess) onSuccess();
                } else {
                    setViewMode('create-profile');
                }
            } catch (err: any) {
                const raw = typeof err === 'string' ? err : (err?.message || 'OAuth sign-in failed');
                showToast(raw, { variant: 'error', durationMs: 3500 });
            } finally {
                setIsLoading(false);
            }
        })();
    }, [pendingCallback, clearPendingCallback, onSuccess]);

    // Local Profile Creation Inputs
    const [profileName, setProfileName] = useState<string>('');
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
        : profileName.trim()
          ? (seedVariation > 0 ? `${profileName.trim()}_${seedVariation}` : profileName.trim())
          : '';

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

    const handleAuthSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const trimmedEmail = email.trim();
        if (!trimmedEmail || !password || isLoading) return;

        if (password.length < 6) {
            showToast('Password must be at least 6 characters', { variant: 'error', durationMs: 3500 });
            return;
        }

        if (viewMode === 'signup' && password !== confirmPassword) {
            showToast('Passwords do not match', { variant: 'error', durationMs: 3500 });
            return;
        }

        setIsLoading(true);
        setInfoMsg('');

        try {
            if (viewMode === 'signup') {
                const res = await engineApi.cloudSignup(trimmedEmail, password);
                if (res && res.confirmed === false) {
                    const msg = typeof res.message === 'string' ? res.message : 'Confirmation link sent. Please verify your email.';
                    setInfoMsg(msg);
                } else if (res && res.setup_complete) {
                    if (onSuccess) onSuccess();
                } else {
                    setViewMode('create-profile');
                }
            } else {
                const res = await engineApi.cloudLogin(trimmedEmail, password);
                if (res && res.setup_complete) {
                    if (onSuccess) onSuccess();
                } else {
                    setViewMode('create-profile');
                }
            }
        } catch (err: any) {
            const raw = typeof err === 'string' ? err : (err?.message || 'Authentication failed');
            showToast(raw, { variant: 'error', durationMs: 3500 });
        } finally {
            setIsLoading(false);
        }
    };

    const handleSocialLogin = async (provider: 'discord' | 'github' | 'google') => {
        setIsLoading(true);
        try {
            const res = await engineApi.cloudOAuthUrl(provider);
            if (res && res.url) {
                try {
                    await openUrl(res.url);
                } catch (openErr) {
                    console.warn('[LoginPage] openUrl failed, trying fallback:', openErr);
                    window.open(res.url, '_blank');
                }
            }
        } catch (err: any) {
            const raw = typeof err === 'string' ? err : (err?.message || `Failed to initiate ${provider} sign-in`);
            showToast(raw, { variant: 'error', durationMs: 3500 });
        } finally {
            setIsLoading(false);
        }
    };

    const handleCreateLocalProfile = async (e: React.FormEvent) => {
        e.preventDefault();
        const trimmed = profileName.trim();
        if (!trimmed) return;

        const pinString = pinDigits.join('');
        if (isPinEnabled && pinString.length !== 4) return;

        setIsLoading(true);

        try {
            const pinVal = isPinEnabled && pinString.length === 4 ? pinString : undefined;
            const res = await engineApi.setupLocalOnboarding(trimmed, liveSeed || trimmed, pinVal);
            console.log('[LoginPage] Local onboarding complete on Delulu Core:', res);
            if (onSuccess) {
                onSuccess(res.profile);
            } else if (onContinueLocal) {
                onContinueLocal();
            }
        } catch (err: any) {
            console.error('[LoginPage] Onboarding error:', err);
            showToast(typeof err === 'string' ? err : 'Failed to create profile. Please try again.', { variant: 'error', durationMs: 3500 });
        } finally {
            setIsLoading(false);
        }
    };

    const enteredPinLength = pinDigits.join('').length;
    const canSubmitProfile =
        profileName.trim().length > 0 &&
        !isInvalidCustomUrl &&
        (!isPinEnabled || enteredPinLength === 4);

    return (
        <div className="login-viewport">
            {/* Main Center Auth Form */}
            <main className="login-main">
                <div className="login-card">
                    {viewMode !== 'create-profile' ? (
                        <>
                            <div className="login-header">
                                <h1 className="login-title">
                                    {viewMode === 'login' ? 'Lights. Camera. You.' : 'Create an account'}
                                </h1>
                                <p className="login-subtitle">
                                    {viewMode === 'login'
                                        ? 'Your next favorite is waiting'
                                        : 'Sign up to sync your preferences and continue watching'}
                                </p>
                            </div>

                            <form onSubmit={handleAuthSubmit} className="login-form">
                                <div className="login-input-group">
                                    <input
                                        type="email"
                                        className="login-input"
                                        placeholder="Email address"
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        required
                                        autoFocus
                                    />
                                </div>

                                <div className="login-input-group login-password-wrapper">
                                    <input
                                        type={showPassword ? 'text' : 'password'}
                                        className="login-input password-input"
                                        placeholder="Password"
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        required
                                    />
                                    <button
                                        type="button"
                                        className="password-toggle-btn"
                                        onClick={() => setShowPassword((prev) => !prev)}
                                        aria-label="Toggle password visibility"
                                        tabIndex={-1}
                                    >
                                        {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                    </button>
                                </div>

                                {viewMode === 'signup' && (
                                    <div className="login-input-group login-password-wrapper">
                                        <input
                                            type={showConfirmPassword ? 'text' : 'password'}
                                            className="login-input password-input"
                                            placeholder="Confirm password"
                                            value={confirmPassword}
                                            onChange={(e) => setConfirmPassword(e.target.value)}
                                            required
                                        />
                                        <button
                                            type="button"
                                            className="password-toggle-btn"
                                            onClick={() => setShowConfirmPassword((prev) => !prev)}
                                            aria-label="Toggle password visibility"
                                            tabIndex={-1}
                                        >
                                            {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                        </button>
                                    </div>
                                )}

                                {infoMsg && (
                                    <div style={{
                                        color: '#60a5fa',
                                        fontSize: '0.84rem',
                                        backgroundColor: 'rgba(59, 130, 246, 0.1)',
                                        border: '1px solid rgba(59, 130, 246, 0.25)',
                                        padding: '8px 12px',
                                        borderRadius: '8px',
                                        textAlign: 'center',
                                        marginBottom: '6px'
                                    }}>
                                        {infoMsg}
                                    </div>
                                )}

                                <button
                                    type="submit"
                                    className="login-submit-btn"
                                    disabled={isLoading}
                                >
                                    <Lock size={15} />
                                    <span>
                                        {isLoading
                                            ? 'Authenticating...'
                                            : viewMode === 'login'
                                                ? 'Sign In'
                                                : 'Sign Up'}
                                    </span>
                                </button>
                            </form>

                            {/* Divider */}
                            <div className="login-divider">
                                <span>or</span>
                            </div>

                            {/* Social OAuth & Local Account Buttons */}
                            <div className="login-social-group">
                                <div className="login-social-row">
                                    <button
                                        type="button"
                                        className="social-auth-btn"
                                        onClick={() => handleSocialLogin('github')}
                                    >
                                        <img
                                            src={githubIcon}
                                            alt="GitHub"
                                            className="social-auth-icon github-icon"
                                        />
                                        <span>GitHub</span>
                                    </button>

                                    <button
                                        type="button"
                                        className="social-auth-btn"
                                        onClick={() => handleSocialLogin('discord')}
                                    >
                                        <svg
                                            className="social-auth-icon"
                                            viewBox="0 0 24 24"
                                            width="18"
                                            height="18"
                                            fill="#5865F2"
                                        >
                                            <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.929 1.793 8.18 1.793 12.061 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.894.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
                                        </svg>
                                        <span>Discord</span>
                                    </button>
                                </div>

                                <button
                                    type="button"
                                    className="social-auth-btn"
                                    onClick={() => handleSocialLogin('google')}
                                >
                                    <img
                                        src={googleIcon}
                                        alt="Google"
                                        className="social-auth-icon"
                                    />
                                    <span>Continue with Google</span>
                                </button>
                            </div>

                            {/* Divider above local account */}
                            <div className="login-divider">
                                <span>or</span>
                            </div>

                            {/* Continue with local account Button */}
                            <button
                                type="button"
                                className="local-account-btn"
                                disabled={isLoading}
                                onClick={async () => {
                                    setIsLoading(true);
                                    try {
                                        const status = await engineApi.getAccount();
                                        if (status && status.has_account && (status.profile_count ?? 0) > 0) {
                                            if (onContinueLocal) {
                                                onContinueLocal();
                                            }
                                        } else {
                                            setViewMode('create-profile');
                                        }
                                    } catch {
                                        setViewMode('create-profile');
                                    } finally {
                                        setIsLoading(false);
                                    }
                                }}
                            >
                                <span>Continue with local account</span>
                            </button>

                            {viewMode === 'signup' && (
                                <p
                                    style={{
                                        marginTop: 14,
                                        marginBottom: 4,
                                        fontSize: '0.76rem',
                                        lineHeight: 1.5,
                                        color: 'rgba(255, 255, 255, 0.45)',
                                        textAlign: 'center',
                                    }}
                                >
                                    By signing up, you agree to our{' '}
                                    <button
                                        type="button"
                                        className="switch-state-btn"
                                        style={{ fontSize: 'inherit' }}
                                        onClick={() => void openUrl('https://delusion.tech/terms')}
                                    >
                                        Terms of Service
                                    </button>{' '}
                                    and{' '}
                                    <button
                                        type="button"
                                        className="switch-state-btn"
                                        style={{ fontSize: 'inherit' }}
                                        onClick={() => void openUrl('https://delusion.tech/privacy')}
                                    >
                                        Privacy Policy
                                    </button>
                                    .
                                </p>
                            )}

                            {/* Switch between Sign in and Sign up */}
                            <div className="login-switch-footer">
                                {viewMode === 'signup' ? (
                                    <span>
                                        Already have an account?{' '}
                                        <button
                                            type="button"
                                            className="switch-state-btn"
                                            onClick={() => {
                                                setViewMode('login');
                                                setPassword('');
                                                setConfirmPassword('');
                                            }}
                                        >
                                            Sign in
                                        </button>
                                    </span>
                                ) : (
                                    <span>
                                        Don't have an account?{' '}
                                        <button
                                            type="button"
                                            className="switch-state-btn"
                                            onClick={() => {
                                                setViewMode('signup');
                                                setPassword('');
                                            }}
                                        >
                                            Sign up
                                        </button>
                                    </span>
                                )}
                            </div>
                        </>
                    ) : (
                        /* MODE 3: CREATE PROFILE FOR LOCAL ACCOUNT (Actual Onboarding on Delulu Core) */
                        <div className="login-create-profile-view">
                            <button
                                type="button"
                                className="login-back-btn"
                                onClick={() => {
                                    setViewMode('login');
                                }}
                            >
                                <ArrowLeft size={16} />
                                <span>Back to login</span>
                            </button>

                            <div className="login-header">
                                <h1 className="login-title">Create Profile</h1>
                                <p className="login-subtitle">
                                    Set your profile name and avatar to personalize your experience
                                </p>
                            </div>

                            <form onSubmit={handleCreateLocalProfile} className="login-form">
                                {/* Profile Circle with Live Blobatar & ? placeholder */}
                                <div className="create-avatar-wrapper">
                                    <div className={`create-avatar-circle ${liveSeed ? 'has-avatar' : ''}`}>
                                        {liveSeed ? (
                                            <ProfileAvatar
                                                seed={liveSeed}
                                                size={104}
                                                className="create-blobatar-preview"
                                            />
                                        ) : (
                                            <span className="create-avatar-placeholder">?</span>
                                        )}
                                    </div>

                                    {(profileName.trim() || trimmedCustomUrl) && (
                                        <button
                                            type="button"
                                            className="randomize-avatar-btn"
                                            onClick={() => {
                                                setCustomAvatarUrl('');
                                                setSeedVariation((prev) => prev + 1);
                                            }}
                                            title="Generate another variation for this name"
                                        >
                                            <Shuffle size={13} />
                                            <span>Shuffle style</span>
                                        </button>
                                    )}
                                </div>

                                <div className="login-input-group">
                                    <input
                                        type="text"
                                        className="login-input"
                                        placeholder="Profile Name (e.g. Ada Lovelace)"
                                        value={profileName}
                                        onChange={(e) => setProfileName(e.target.value)}
                                        autoFocus
                                        maxLength={24}
                                        required
                                    />
                                </div>

                                <div className="login-input-group">
                                    <input
                                        type="url"
                                        className="login-input"
                                        placeholder="Custom Avatar URL (optional https://...)"
                                        value={customAvatarUrl}
                                        onChange={(e) => setCustomAvatarUrl(e.target.value)}
                                        maxLength={512}
                                    />
                                    {isInvalidCustomUrl && (
                                        <span style={{ display: 'block', color: '#ff7b72', fontSize: '0.76rem', marginTop: 6 }}>
                                            Must start with https://
                                        </span>
                                    )}
                                </div>

                                {/* 4-digit PIN setup section */}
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

                                <button
                                    type="submit"
                                    className="login-submit-btn"
                                    disabled={!canSubmitProfile || isLoading}
                                >
                                    <Lock size={15} />
                                    <span>{isLoading ? 'Creating Profile...' : 'Create Profile & Start Watching'}</span>
                                </button>
                            </form>
                        </div>
                    )}
                </div>
            </main>
        </div>
    );
};
