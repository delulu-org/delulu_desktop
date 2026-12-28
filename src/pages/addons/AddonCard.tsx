import React, { useState, useRef, useEffect } from 'react';
import {
    Download,
    Trash2,
    ExternalLink,
    Key,
    ShieldCheck,
    AlertCircle,
    Check,
    RefreshCw,
    Share2,
    MoreVertical,
} from 'lucide-react';
import { open as openUrl } from '@tauri-apps/plugin-shell';
import type { AddonType } from '@delulu/shell';
import { ToggleSwitch } from '../settings/common/ToggleSwitch';
import { useAddonStore } from '../../store/useAddonStore';
import './AddonCard.css';

const DEFAULT_ADDON_LOGO = 'https://i.postimg.cc/8z1H7bpV/default-addon-logo.png';

export interface UnifiedAddon {
    uid: string;
    id: string;
    name: string;
    version: string;
    addon_type: AddonType;
    description: string;
    publisher?: string;
    manifest_url?: string;
    logo?: string | null;
    is_installed: boolean;
    is_enabled?: boolean;
    installed_version?: string | null;
    available_version?: string | null;
    update_available: boolean;
    has_meta_capability?: boolean;
    has_direct_stream_capability?: boolean;
    has_torrent_capability?: boolean;
    has_subtitle_capability?: boolean;
    capabilities?: string[];
    api_key_required?: boolean | null;
    api_key_page_url?: string | null;
    is_authorized?: boolean | null;
    api_key_status?: string | null;
}

interface AddonCardProps {
    addon: UnifiedAddon;
    mode?: 'catalog' | 'installed' | 'all';
}

export const AddonCard: React.FC<AddonCardProps> = ({ addon, mode = 'all' }) => {
    const {
        toggleAddon,
        customInstallAddon,
        uninstallAddon,
        checkAddonUpdate,
        updateAddon,
        setApiKey,
        deleteApiKey,
    } = useAddonStore();

    const [isOperating, setIsOperating] = useState(false);
    const [apiKeyInput, setApiKeyInput] = useState('');
    const [isEditingKey, setIsEditingKey] = useState(!addon.is_authorized);
    const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    const isInstalled = addon.is_installed;
    const isEnabled = addon.is_enabled ?? true;
    const requiresApiKey = !!addon.api_key_required;
    const isAuthorized = !!addon.is_authorized;

    const [isCopied, setIsCopied] = useState(false);
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const menuRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!isMenuOpen) return;
        const handleClickOutside = (e: MouseEvent) => {
            if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
                setIsMenuOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [isMenuOpen]);

    // ── Share Addon (Copy Manifest URL) ──────────────────────────────────────
    const handleCopyShareUrl = async () => {
        if (!addon.manifest_url) return;
        try {
            await navigator.clipboard.writeText(addon.manifest_url);
            setIsCopied(true);
            setTimeout(() => setIsCopied(false), 2000);
        } catch (err) {
            console.error('[AddonCard] Failed to copy manifest URL:', err);
        }
    };

    // ── External URL Opener ──────────────────────────────────────────────────
    const handleOpenKeyUrl = async () => {
        if (!addon.api_key_page_url) return;
        try {
            await openUrl(addon.api_key_page_url);
        } catch (err) {
            console.warn('[AddonCard] openUrl failed, using window.open fallback:', err);
            window.open(addon.api_key_page_url, '_blank');
        }
    };

    // ── Toggle Enabled / Disabled ────────────────────────────────────────────
    const handleToggle = async () => {
        if (isOperating) return;
        try {
            await toggleAddon(addon.uid);
        } catch (err: any) {
            setFeedback({ type: 'error', text: err?.message || 'Failed to toggle addon' });
        }
    };

    // ── Install Addon (via Manifest URL) ─────────────────────────────────────
    const handleInstall = async () => {
        if (isOperating) return;
        if (!addon.manifest_url) {
            setFeedback({ type: 'error', text: 'Addon manifest URL is unavailable' });
            return;
        }
        setIsOperating(true);
        setFeedback(null);
        try {
            const success = await customInstallAddon(addon.manifest_url);
            if (!success) {
                setFeedback({
                    type: 'error',
                    text: useAddonStore.getState().error || 'Installation failed',
                });
            }
        } catch (err: any) {
            setFeedback({ type: 'error', text: err?.message || 'Failed to install addon' });
        } finally {
            setIsOperating(false);
        }
    };

    // ── Update Installed Addon ───────────────────────────────────────────────
    const handleUpdate = async () => {
        if (isOperating) return;
        setIsOperating(true);
        setFeedback(null);
        try {
            const success = await updateAddon(addon.uid);
            if (success) {
                setFeedback({ type: 'success', text: 'Addon updated successfully' });
            } else {
                setFeedback({
                    type: 'error',
                    text: useAddonStore.getState().error || 'Update failed',
                });
            }
        } catch (err: any) {
            setFeedback({ type: 'error', text: err?.message || 'Failed to update addon' });
        } finally {
            setIsOperating(false);
        }
    };

    // ── Check Single Addon Update ────────────────────────────────────────────
    const handleCheckUpdate = async () => {
        if (isOperating) return;
        setIsOperating(true);
        setFeedback(null);
        try {
            const info = await checkAddonUpdate(addon.uid);
            if (!info) {
                setFeedback({
                    type: 'error',
                    text: useAddonStore.getState().error || 'Failed to check updates',
                });
            } else if (info.update_available && info.available_version) {
                setFeedback({
                    type: 'success',
                    text: `v${info.available_version} is available`,
                });
            } else {
                setFeedback({ type: 'success', text: 'Already up to date' });
            }
        } catch (err: any) {
            setFeedback({ type: 'error', text: err?.message || 'Failed to check updates' });
        } finally {
            setIsOperating(false);
        }
    };

    // ── Uninstall Addon ──────────────────────────────────────────────────────
    const handleUninstall = async () => {
        if (isOperating) return;
        setIsOperating(true);
        setFeedback(null);
        try {
            const success = await uninstallAddon(addon.uid);
            if (!success) {
                setFeedback({ type: 'error', text: 'Uninstall failed' });
            }
        } catch (err: any) {
            setFeedback({ type: 'error', text: err?.message || 'Failed to uninstall addon' });
        } finally {
            setIsOperating(false);
        }
    };

    // ── Save & Verify API Key ────────────────────────────────────────────────
    const handleSaveApiKey = async (e: React.FormEvent) => {
        e.preventDefault();
        const trimmed = apiKeyInput.trim();
        if (!trimmed) return;

        setIsOperating(true);
        setFeedback(null);
        try {
            const saveSuccess = await setApiKey(addon.uid, trimmed);
            if (saveSuccess) {
                setFeedback({ type: 'success', text: 'API Key verified and saved successfully!' });
                setApiKeyInput('');
                setIsEditingKey(false);
            } else {
                setFeedback({
                    type: 'error',
                    text: useAddonStore.getState().error || 'API Key verification failed',
                });
            }
        } catch (err: any) {
            setFeedback({ type: 'error', text: err?.message || 'API Key verification failed' });
        } finally {
            setIsOperating(false);
        }
    };

    // ── Delete API Key ───────────────────────────────────────────────────────
    const handleDeleteApiKey = async () => {
        if (isOperating) return;
        setIsOperating(true);
        setFeedback(null);
        try {
            await deleteApiKey(addon.uid);
            setIsEditingKey(true);
            setFeedback({ type: 'success', text: 'API Key removed' });
        } catch (err: any) {
            setFeedback({ type: 'error', text: err?.message || 'Failed to delete API Key' });
        } finally {
            setIsOperating(false);
        }
    };

    return (
        <div className={`addon-card ${isInstalled && !isEnabled ? 'disabled-addon' : ''}`}>
            {/* ── Top Main Row ── */}
            <div className="addon-main-row">
                <div className="addon-info-group">
                    {/* Addon Logo (Bigger 76x76) */}
                    <div className="addon-logo-box">
                        <img
                            src={addon.logo?.trim() || DEFAULT_ADDON_LOGO}
                            alt={addon.name}
                            className="addon-logo-img"
                            onError={(e) => {
                                if (e.currentTarget.src !== DEFAULT_ADDON_LOGO) {
                                    e.currentTarget.src = DEFAULT_ADDON_LOGO;
                                }
                            }}
                        />
                    </div>

                    {/* Addon Details */}
                    <div className="addon-details">
                        <div className="addon-title-row">
                            <span className="addon-name">{addon.name}</span>
                            <span className="addon-meta-separator">•</span>
                            <span className="addon-meta-version">v{addon.version}</span>
                            <span className="addon-meta-separator">•</span>
                            <span className="addon-meta-type">{addon.addon_type.toUpperCase()}</span>
                            {addon.publisher && (
                                <>
                                    <span className="addon-meta-separator">•</span>
                                    <span className="addon-meta-publisher">by {addon.publisher}</span>
                                </>
                            )}
                            {mode === 'installed' && addon.update_available && (
                                <span className="addon-update-tag">
                                    <RefreshCw size={11} className="spin-on-update" />
                                    {addon.available_version
                                        ? `Update v${addon.available_version}`
                                        : 'Update Available'}
                                </span>
                            )}
                        </div>

                        {addon.description && (
                            <p className="addon-desc">{addon.description}</p>
                        )}
                    </div>
                </div>

                {/* ── Action Controls (Catalog: Share & Install/Update | Installed: 3-Dot on top, Toggle under it) ── */}
                {mode === 'installed' ? (
                    <div className="addon-installed-controls">
                        <div className="addon-more-menu-container" ref={menuRef}>
                            <button
                                type="button"
                                className={`addon-btn-more ${isMenuOpen ? 'active' : ''}`}
                                onClick={() => setIsMenuOpen((prev) => !prev)}
                                title="More options"
                                aria-label={`More options for ${addon.name}`}
                                aria-expanded={isMenuOpen}
                                aria-haspopup="true"
                            >
                                <MoreVertical size={18} strokeWidth={2} />
                            </button>

                            {isMenuOpen && (
                                <div className="addon-more-menu-dropdown" role="menu">
                                    {addon.update_available ? (
                                        <button
                                            type="button"
                                            role="menuitem"
                                            className="addon-menu-item update"
                                            onClick={() => {
                                                setIsMenuOpen(false);
                                                handleUpdate();
                                            }}
                                            disabled={isOperating}
                                        >
                                            <RefreshCw size={14} strokeWidth={2} className={isOperating ? 'spin-animation' : ''} />
                                            <span>{isOperating ? 'Updating...' : 'Update Addon'}</span>
                                        </button>
                                    ) : addon.manifest_url ? (
                                        <button
                                            type="button"
                                            role="menuitem"
                                            className="addon-menu-item"
                                            onClick={() => {
                                                setIsMenuOpen(false);
                                                handleCheckUpdate();
                                            }}
                                            disabled={isOperating}
                                        >
                                            <RefreshCw size={14} strokeWidth={2} className={isOperating ? 'spin-animation' : ''} />
                                            <span>Check for update</span>
                                        </button>
                                    ) : null}

                                    {(addon.update_available || addon.manifest_url) && addon.manifest_url && (
                                        <div className="addon-menu-separator" />
                                    )}

                                    {addon.manifest_url && (
                                        <button
                                            type="button"
                                            role="menuitem"
                                            className="addon-menu-item"
                                            onClick={() => {
                                                setIsMenuOpen(false);
                                                handleCopyShareUrl();
                                            }}
                                        >
                                            {isCopied ? (
                                                <Check size={14} strokeWidth={2.2} />
                                            ) : (
                                                <Share2 size={14} strokeWidth={2} />
                                            )}
                                            <span>{isCopied ? 'Copied URL!' : 'Share Addon'}</span>
                                        </button>
                                    )}

                                    {(addon.update_available || addon.manifest_url) && (
                                        <div className="addon-menu-separator" />
                                    )}

                                    <button
                                        type="button"
                                        role="menuitem"
                                        className="addon-menu-item danger"
                                        onClick={() => {
                                            setIsMenuOpen(false);
                                            handleUninstall();
                                        }}
                                        disabled={isOperating}
                                    >
                                        <Trash2 size={14} strokeWidth={2} />
                                        <span>Uninstall Addon</span>
                                    </button>
                                </div>
                            )}
                        </div>

                        <ToggleSwitch
                            checked={isEnabled}
                            onChange={handleToggle}
                            disabled={isOperating}
                            ariaLabel={`Enable or disable ${addon.name}`}
                        />
                    </div>
                ) : (
                    <div className="addon-controls">
                        {addon.manifest_url && (
                            <button
                                type="button"
                                className="addon-btn-share"
                                onClick={handleCopyShareUrl}
                                title={isCopied ? 'Copied manifest URL!' : 'Share addon (copy manifest URL)'}
                                aria-label="Share addon"
                            >
                                {isCopied ? (
                                    <Check size={14} strokeWidth={2.4} />
                                ) : (
                                    <Share2 size={14} strokeWidth={1.8} />
                                )}
                            </button>
                        )}

                        {isInstalled ? (
                            addon.update_available ? (
                                <button
                                    type="button"
                                    className="addon-btn-update"
                                    onClick={handleUpdate}
                                    disabled={isOperating}
                                    title="Update to latest version"
                                >
                                    <RefreshCw size={13} className={isOperating ? 'spin-animation' : ''} />
                                    {isOperating ? 'Updating...' : 'Update'}
                                </button>
                            ) : (
                                <div className="addon-installed-badge">
                                    <Check size={12} strokeWidth={2.5} />
                                    Installed
                                </div>
                            )
                        ) : (
                            <button
                                type="button"
                                className="addon-btn-install"
                                onClick={handleInstall}
                                disabled={isOperating}
                            >
                                <Download size={13} strokeWidth={2.2} />
                                {isOperating ? 'Installing...' : 'Install'}
                            </button>
                        )}
                    </div>
                )}
            </div>

            {/* ── API Key Configuration Section (When Installed & Required) ── */}
            {isInstalled && requiresApiKey && (
                <div className="addon-api-key-section">
                    <div className="addon-api-key-header">
                        <div className="addon-api-key-title">
                            <Key size={14} color="#a1a1aa" />
                            <span>API Key</span>
                            {isAuthorized ? (
                                <span className="addon-status-pill authorized">
                                    <ShieldCheck size={12} />
                                    Active & Configured
                                </span>
                            ) : (
                                <span className="addon-status-pill key-needed">
                                    <AlertCircle size={12} />
                                    Key Required
                                </span>
                            )}
                        </div>

                        {addon.api_key_page_url && (
                            <button
                                type="button"
                                className="addon-btn-get-key"
                                onClick={handleOpenKeyUrl}
                                title="Open provider page to get your API key"
                            >
                                Get API Key
                                <ExternalLink size={12} strokeWidth={2} />
                            </button>
                        )}
                    </div>

                    {/* API Key Form or Edit Toggle */}
                    {isEditingKey ? (
                        <form className="addon-api-key-form" onSubmit={handleSaveApiKey}>
                            <input
                                type="password"
                                className="addon-api-key-input"
                                placeholder="Paste your API key here..."
                                value={apiKeyInput}
                                onChange={(e) => setApiKeyInput(e.target.value)}
                                disabled={isOperating}
                                autoFocus={!isAuthorized}
                            />
                            <button
                                type="submit"
                                className="addon-btn-key-save"
                                disabled={isOperating || !apiKeyInput.trim()}
                            >
                                <Check size={14} strokeWidth={2.2} />
                                {isOperating ? 'Verifying...' : 'Save & Verify'}
                            </button>
                            {isAuthorized && (
                                <button
                                    type="button"
                                    className="addon-btn-key-delete"
                                    onClick={() => setIsEditingKey(false)}
                                    disabled={isOperating}
                                >
                                    Cancel
                                </button>
                            )}
                        </form>
                    ) : (
                        <div className="addon-api-key-form">
                            <input
                                type="text"
                                className="addon-api-key-input"
                                value="••••••••••••••••••••••••••••••••"
                                disabled
                                style={{ letterSpacing: '2px', opacity: 0.6 }}
                            />
                            <button
                                type="button"
                                className="addon-btn-key-save"
                                onClick={() => setIsEditingKey(true)}
                                disabled={isOperating}
                            >
                                Change Key
                            </button>
                            <button
                                type="button"
                                className="addon-btn-key-delete"
                                onClick={handleDeleteApiKey}
                                disabled={isOperating}
                                title="Remove saved API key"
                            >
                                Remove
                            </button>
                        </div>
                    )}
                </div>
            )}

            {/* ── Feedback Message ── */}
            {feedback && (
                <div
                    className={`addon-feedback-msg ${
                        feedback.type === 'success' ? 'feedback-success' : 'feedback-error'
                    }`}
                >
                    {feedback.type === 'success' ? (
                        <Check size={13} strokeWidth={2.2} />
                    ) : (
                        <AlertCircle size={13} strokeWidth={2.2} />
                    )}
                    <span>{feedback.text}</span>
                </div>
            )}
        </div>
    );
};
