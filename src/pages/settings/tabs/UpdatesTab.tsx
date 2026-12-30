import React, { useEffect, useState } from 'react';
import { getVersion } from '@tauri-apps/api/app';
import { open as openExternal } from '@tauri-apps/plugin-shell';
import { delulu } from '@delulu/shell';
import { RefreshCw, CheckCircle2, Download, RotateCcw, AlertCircle, ExternalLink } from 'lucide-react';
import { useUpdateStore } from '../../../store/useUpdateStore';
import { ToggleSwitch } from '../common/ToggleSwitch';
import './UpdatesTab.css';

const AUTO_UPDATE_STORAGE_KEY = 'delulu_auto_check_updates';

const SOURCE_URLS = {
    app: 'https://github.com/delulu-org/delulu_desktop',
    core: 'https://github.com/delulu-org/delulu_core',
    shell: 'https://github.com/delulu-org/delulu_shell_lib',
} as const;

export const UpdatesTab: React.FC = () => {
    const status = useUpdateStore((s) => s.status);
    const availableVersion = useUpdateStore((s) => s.availableVersion);
    const downloadProgress = useUpdateStore((s) => s.downloadProgress);
    const lastCheckedLabel = useUpdateStore((s) => s.lastCheckedLabel);
    const errorMessage = useUpdateStore((s) => s.errorMessage);
    const handlePrimaryAction = useUpdateStore((s) => s.handlePrimaryAction);

    const [autoCheck, setAutoCheck] = useState<boolean>(() => {
        try {
            const saved = localStorage.getItem(AUTO_UPDATE_STORAGE_KEY);
            return saved === null ? true : saved === 'true';
        } catch {
            return true;
        }
    });
    const [appVersion, setAppVersion] = useState<string>('—');
    const [coreVersion, setCoreVersion] = useState<string>('—');
    const [shellVersion, setShellVersion] = useState<string>('—');

    useEffect(() => {
        let cancelled = false;
        void getVersion()
            .then((v) => {
                if (!cancelled && v) setAppVersion(v);
            })
            .catch(() => {});
        void delulu.core
            .getComponentVersions()
            .then((res) => {
                if (cancelled) return;
                if (res.coreVersion) setCoreVersion(res.coreVersion);
                if (res.shellVersion) setShellVersion(res.shellVersion);
            })
            .catch(() => {});
        return () => {
            cancelled = true;
        };
    }, []);

    const handleOpenSource = async (url: string) => {
        try {
            await openExternal(url);
        } catch {
            window.open(url, '_blank', 'noopener,noreferrer');
        }
    };

    const handleAutoCheckChange = (checked: boolean) => {
        setAutoCheck(checked);
        try {
            localStorage.setItem(AUTO_UPDATE_STORAGE_KEY, String(checked));
        } catch {
            // Ignore storage errors
        }
    };

    const getHeadline = (): { title: string; badge?: string } => {
        switch (status) {
            case 'checking':
                return { title: 'Checking for updates...' };
            case 'up-to-date':
                return { title: "You're up to date" };
            case 'available':
                return {
                    title: 'Update available',
                    badge: availableVersion ? `v${availableVersion}` : undefined,
                };
            case 'downloading':
                return {
                    title: 'Downloading update',
                    badge: availableVersion ? `v${availableVersion}` : undefined,
                };
            case 'ready':
                return {
                    title: 'Ready to install',
                    badge: availableVersion ? `v${availableVersion}` : undefined,
                };
            case 'error':
                return { title: 'Update check failed' };
            default:
                return { title: 'App updates' };
        }
    };

    const renderStatusText = () => {
        switch (status) {
            case 'checking':
                return 'Looking for the latest release';
            case 'up-to-date':
                return lastCheckedLabel;
            case 'available':
                return 'Ready to download';
            case 'downloading':
                return `${downloadProgress}%`;
            case 'ready':
                return 'Restart Delulu to apply the update';
            case 'error':
                return errorMessage || 'Could not check for updates';
            default:
                return lastCheckedLabel;
        }
    };

    const renderStatusIcon = () => {
        switch (status) {
            case 'checking':
                return <RefreshCw size={14} className="updates-icon-spin" aria-hidden="true" />;
            case 'up-to-date':
                return <CheckCircle2 size={14} className="updates-icon-success" aria-hidden="true" />;
            case 'available':
            case 'downloading':
                return <Download size={14} className="updates-icon-accent" aria-hidden="true" />;
            case 'ready':
                return <RotateCcw size={14} className="updates-icon-accent" aria-hidden="true" />;
            case 'error':
                return <AlertCircle size={14} className="updates-icon-error" aria-hidden="true" />;
            default:
                return null;
        }
    };

    const getButtonLabel = () => {
        switch (status) {
            case 'checking':
                return 'Checking...';
            case 'available':
                return 'Download & install';
            case 'downloading':
                return `Downloading ${downloadProgress}%`;
            case 'ready':
                return 'Restart now';
            default:
                return 'Check for updates';
        }
    };

    const isBusy = status === 'checking' || status === 'downloading';
    const headline = getHeadline();

    return (
        <div className="updates-tab-content">
            <h2 className="updates-section-title">Updates</h2>

            <div className="updates-header-row">
                <div className="updates-version-meta">
                    <div className="updates-title-line">
                        <span className="updates-app-name">{headline.title}</span>
                        {headline.badge && (
                            <span className="updates-version-badge">{headline.badge}</span>
                        )}
                    </div>
                    <div className="updates-status-line">
                        {renderStatusIcon()}
                        <span>{renderStatusText()}</span>
                    </div>
                </div>

                <button
                    type="button"
                    className="updates-primary-btn"
                    disabled={isBusy}
                    onClick={handlePrimaryAction}
                >
                    {getButtonLabel()}
                </button>
            </div>

            {status === 'downloading' && (
                <div
                    className="updates-progress-track"
                    role="progressbar"
                    aria-valuenow={downloadProgress}
                    aria-valuemin={0}
                    aria-valuemax={100}
                >
                    <div
                        className="updates-progress-fill"
                        style={{ width: `${Math.min(100, Math.max(0, downloadProgress))}%` }}
                    />
                </div>
            )}

            <div className="updates-divider" />

            <div className="updates-pref-row">
                <div className="updates-pref-text">
                    <span className="updates-pref-title">Automatically check for updates</span>
                    <span className="updates-pref-desc">
                        Check for new releases in the background on startup
                    </span>
                </div>
                <ToggleSwitch
                    checked={autoCheck}
                    onChange={handleAutoCheckChange}
                    ariaLabel="Automatically check for updates"
                />
            </div>

            <div className="updates-divider" />

            <div className="updates-versions-list">
                {[
                    { label: 'App Version', value: appVersion, url: SOURCE_URLS.app },
                    { label: 'Core Version', value: coreVersion, url: SOURCE_URLS.core },
                    { label: 'Shell Version', value: shellVersion, url: SOURCE_URLS.shell },
                ].map((row) => (
                    <div key={row.label} className="updates-version-row">
                        <span className="updates-version-label">{row.label}</span>
                        <div className="updates-version-right">
                            <span className="updates-version-value">{row.value}</span>
                            <button
                                type="button"
                                className="updates-source-btn"
                                onClick={() => void handleOpenSource(row.url)}
                                title={`Open ${row.label} source code`}
                            >
                                <span>Source</span>
                                <ExternalLink size={12} />
                            </button>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
};
