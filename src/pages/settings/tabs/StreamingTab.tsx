import React, { useState, useEffect } from 'react';
import { X, Sparkles, HardDrive } from 'lucide-react';
import { CustomSelect } from '../common/CustomSelect';
import { ToggleSwitch } from '../common/ToggleSwitch';
import {
    useSettingsStore,
    bytesToCacheLabel,
    cacheLabelToBytes,
} from '../../../store/useSettingsStore';
import { delulu, isTauriAvailable } from '@delulu/shell';
import type { PreferredResolution, PreferredStreamType, ResolutionFallbackMode } from '@delulu/shell';
import './StreamingTab.css';

const RESOLUTION_OPTIONS = [
    '4k',
    '1440p',
    '1080p',
    '720p',
    '480p',
    '360p',
];


const MIN_SEEDERS_OPTIONS = [
    '3 seeders',
    '5 seeders',
    '10 seeders',
    '15 seeders',
    '25 seeders',
];

const CACHE_SIZES = [
    'No cache',
    '2GiB',
    '5GiB',
    '10GiB',
    '20GiB',
    '50GiB',
    '100GiB',
];

const PLAYBACK_BUFFER_SIZES = [
    '32MiB',
    '64MiB',
    '128MiB',
    '256MiB',
    '512MiB',
    '1GiB',
    '2GiB',
];

const TORRENT_PROFILES = [
    'Optimized',
    'Custom',
];

export const StreamingTab: React.FC = () => {
    const [serverUrl, setServerUrl] = useState<string>('http://127.0.0.1:27650/');
    const [serverStatus, setServerStatus] = useState<'checking' | 'online' | 'offline'>('checking');
    const [isClearingCache, setIsClearingCache] = useState(false);
    const [cacheCleared, setCacheCleared] = useState(false);

    const handleClearCache = async () => {
        if (isClearingCache || !isTauriAvailable()) return;
        setIsClearingCache(true);
        setCacheCleared(false);
        try {
            await delulu.core.engineSettings.clearCache();
            setCacheCleared(true);
            window.setTimeout(() => setCacheCleared(false), 2000);
        } catch (err) {
            console.warn('[StreamingTab] Failed to clear torrent cache:', err);
        } finally {
            setIsClearingCache(false);
        }
    };

    useEffect(() => {
        let isMounted = true;

        const checkStatus = async () => {
            try {
                if (!isTauriAvailable()) {
                    try {
                        const res = await fetch('http://127.0.0.1:27650/api/v1/health');
                        if (!isMounted) return;
                        setServerUrl('http://127.0.0.1:27650/');
                        setServerStatus(res.ok ? 'online' : 'offline');
                    } catch {
                        if (!isMounted) return;
                        setServerUrl('http://127.0.0.1:27650/');
                        setServerStatus('offline');
                    }
                    return;
                }

                const session = await delulu.core.session.get();
                if (!isMounted) return;
                if (session) {
                    const rawUrl = session.http_url || `http://127.0.0.1:${session.port || 27650}`;
                    const formattedUrl = rawUrl.endsWith('/') ? rawUrl : `${rawUrl}/`;
                    setServerUrl(formattedUrl);
                    setServerStatus(session.is_online ? 'online' : 'offline');
                } else {
                    setServerStatus('offline');
                }
            } catch (err) {
                if (!isMounted) return;
                console.warn('[StreamingTab] Could not query core session:', err);
                setServerStatus('offline');
            }
        };

        void checkStatus();

        // 5-second live status heartbeat
        const timer = setInterval(() => {
            void checkStatus();
        }, 5000);

        return () => {
            isMounted = false;
            clearInterval(timer);
        };
    }, []);

    const preferences = useSettingsStore((s) => s.preferences);
    const updateProfilePreference = useSettingsStore((s) => s.updateProfilePreference);

    // Profile-scoped preferences
    const autoPlaySource = preferences.auto_play_source;
    const preferredResolution = preferences.preferred_resolution;
    const resolutionFallbackMode = preferences.resolution_fallback_mode;
    const preferredStreamType = preferences.preferred_stream_type;
    const deadTorrentGuard = preferences.dead_torrent_guard;
    const torrentMinSeeders = `${preferences.torrent_min_seeders} seeders`;

    // Client player buffer & Core-owned engine settings
    const playbackBuffer = useSettingsStore((s) => s.playbackBuffer);
    const setClientSetting = useSettingsStore((s) => s.setClientSetting);
    const engineSettings = useSettingsStore((s) => s.engineSettings);
    const torrentProfile = useSettingsStore((s) => s.torrentProfileMode);
    const setTorrentProfileMode = useSettingsStore((s) => s.setTorrentProfileMode);
    const setEngineSettingsDraft = useSettingsStore((s) => s.setEngineSettingsDraft);
    const updateEngineSettings = useSettingsStore((s) => s.updateEngineSettings);

    const cacheSize = engineSettings ? bytesToCacheLabel(engineSettings.cacheSize) : '2GiB';
    const cachePath = engineSettings?.cacheRoot ?? '';
    const btMaxConnections = engineSettings?.btMaxConnections ?? 0;
    const btRequestTimeout = engineSettings?.btRequestTimeout ?? 0;
    const btDownloadSpeedSoftLimit = engineSettings?.btDownloadSpeedSoftLimit ?? 0;
    const btDownloadSpeedHardLimit = engineSettings?.btDownloadSpeedHardLimit ?? 0;
    const btMinPeersForStable = engineSettings?.btMinPeersForStable ?? 0;
    const btUseUtp = engineSettings?.btUseUtp ?? false;

    const [pendingPath, setPendingPath] = useState(cachePath);
    const [isCacheModalOpen, setIsCacheModalOpen] = useState(false);

    const handleAutoPlaySourceChange = (checked: boolean) => {
        void updateProfilePreference('auto_play_source', checked);
    };

    const handlePreferredResolutionChange = (res: string) => {
        void updateProfilePreference('preferred_resolution', res as PreferredResolution);
        if (res === '4k' && resolutionFallbackMode !== 'lower') {
            void updateProfilePreference('resolution_fallback_mode', 'lower');
        }
    };

    const handleResolutionFallbackModeChange = (mode: ResolutionFallbackMode) => {
        void updateProfilePreference('resolution_fallback_mode', mode);
    };

    const handlePreferredStreamTypeChange = (type: PreferredStreamType) => {
        void updateProfilePreference('preferred_stream_type', type);
    };

    const handleDeadTorrentGuardChange = (checked: boolean) => {
        void updateProfilePreference('dead_torrent_guard', checked);
    };

    const handleTorrentMinSeedersChange = (val: string) => {
        const num = parseInt(val, 10);
        if (!isNaN(num)) {
            void updateProfilePreference('torrent_min_seeders', num);
        }
    };

    const handleCacheSizeChange = (val: string) => {
        const bytes = cacheLabelToBytes(val);
        setEngineSettingsDraft({ cacheSize: bytes });
        void updateEngineSettings({ cacheSize: bytes });
    };

    const handlePlaybackBufferChange = (val: string) => {
        setClientSetting('playbackBuffer', val);
    };

    const handleTorrentProfileChange = (val: string) => {
        setTorrentProfileMode(val === 'Custom' ? 'Custom' : 'Optimized');
    };

    const handleBtMaxConnectionsChange = (val: number) => {
        setEngineSettingsDraft({ btMaxConnections: val });
    };

    const handleBtRequestTimeoutChange = (val: number) => {
        setEngineSettingsDraft({ btRequestTimeout: val });
    };

    const handleBtDownloadSpeedSoftLimitChange = (val: number) => {
        setEngineSettingsDraft({ btDownloadSpeedSoftLimit: val });
    };

    const handleBtDownloadSpeedHardLimitChange = (val: number) => {
        setEngineSettingsDraft({ btDownloadSpeedHardLimit: val });
    };

    const handleBtMinPeersForStableChange = (val: number) => {
        setEngineSettingsDraft({ btMinPeersForStable: val });
    };

    const handleBtUseUtpChange = (val: boolean) => {
        setEngineSettingsDraft({ btUseUtp: val });
        void updateEngineSettings({ btUseUtp: val });
    };

    // Sync pendingPath when modal opens
    useEffect(() => {
        if (isCacheModalOpen) {
            setPendingPath(cachePath);
        }
    }, [isCacheModalOpen, cachePath]);

    // Dismiss modal on Escape key
    useEffect(() => {
        if (!isCacheModalOpen) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setPendingPath(cachePath);
                setIsCacheModalOpen(false);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isCacheModalOpen, cachePath]);

    const handleChangePathClick = async () => {
        try {
            const { open } = await import('@tauri-apps/plugin-dialog');
            const selected = await open({
                directory: true,
                multiple: false,
                defaultPath: pendingPath || cachePath,
                title: 'Select Cache Storage Directory',
            });
            if (selected && typeof selected === 'string') {
                setPendingPath(selected);
            }
        } catch (err) {
            console.warn('Tauri open directory dialog failed, falling back:', err);
            const next = window.prompt('Enter new cache storage path:', pendingPath);
            if (next && next.trim()) {
                setPendingPath(next.trim());
            }
        }
    };

    const handleSave = () => {
        const trimmed = pendingPath.trim();
        if (trimmed) {
            setEngineSettingsDraft({ cacheRoot: trimmed });
            void updateEngineSettings({ cacheRoot: trimmed });
        }
        setIsCacheModalOpen(false);
    };

    const handleCancel = () => {
        setPendingPath(cachePath);
        setIsCacheModalOpen(false);
    };

    return (
        <div className="streaming-tab-content">
            <h2 className="streaming-section-title">Streaming</h2>

            {/* Server URL & Status Section */}
            <div className="streaming-server-section">
                {/* Column Headers */}
                <div className="streaming-table-header">
                    <span className="streaming-col-header">URL</span>
                    <span className="streaming-col-header status">Status</span>
                </div>

                {/* Server Status Pill Card (no radio dot on left) */}
                <div className="streaming-server-card">
                    <div className="streaming-server-left">
                        <span className="streaming-url-text">{serverUrl}</span>
                    </div>

                    <div className="streaming-server-right">
                        <span className={`streaming-status-dot ${serverStatus}`} />
                        <span className="streaming-status-text">
                            {serverStatus === 'online' ? 'Online' : serverStatus === 'checking' ? 'Checking...' : 'Offline'}
                        </span>
                    </div>
                </div>
            </div>

            {/* 1. Seamless Play */}
            <div className="streaming-divider" />
            <div className="streaming-group">
                <div className="streaming-group-header">
                    <span className="streaming-group-icon" aria-hidden="true">
                        <Sparkles size={18} strokeWidth={1.8} />
                    </span>
                    <h3 className="streaming-group-title">Seamless Play</h3>
                </div>

                <div className="streaming-settings-list">
                    {/* Auto Play Source (Master Gate) */}
                    <div className="streaming-setting-row">
                        <div className="streaming-setting-info">
                            <span className="streaming-setting-label">Auto-play best source</span>
                            <span className="streaming-setting-subtext">
                                Instantly play the best stream without opening the source picker
                            </span>
                        </div>
                        <div className="streaming-setting-control">
                            <ToggleSwitch
                                checked={autoPlaySource}
                                onChange={handleAutoPlaySourceChange}
                                ariaLabel="Auto-play best source"
                            />
                        </div>
                    </div>

                    {/* Gated Sub-settings */}
                    <div className={`streaming-gated-group ${!autoPlaySource ? 'disabled' : ''}`}>
                        {/* Preferred Resolution */}
                        <div className="streaming-setting-row">
                            <div className="streaming-setting-info">
                                <span className="streaming-setting-label">Preferred resolution</span>
                                <span className="streaming-setting-subtext">
                                    Target video resolution for instant playback
                                </span>
                            </div>
                            <div className="streaming-setting-control">
                                <CustomSelect
                                    options={RESOLUTION_OPTIONS}
                                    value={preferredResolution}
                                    onChange={handlePreferredResolutionChange}
                                    disabled={!autoPlaySource}
                                    ariaLabel="Preferred resolution"
                                />
                            </div>
                        </div>

                        {/* Resolution Fallback Mode */}
                        <div className="streaming-setting-row">
                            <div className="streaming-setting-info">
                                <span className="streaming-setting-label">Resolution fallback mode</span>
                                <span className="streaming-setting-subtext">
                                    Direction to step if target resolution is missing
                                </span>
                            </div>
                            <div className="streaming-setting-control">
                                <div className="streaming-pill-selector">
                                    <button
                                        type="button"
                                        className={`streaming-pill-btn ${resolutionFallbackMode === 'lower' || preferredResolution === '4k' ? 'active' : ''}`}
                                        onClick={() => handleResolutionFallbackModeChange('lower')}
                                        disabled={!autoPlaySource}
                                    >
                                        Lower
                                    </button>
                                    <button
                                        type="button"
                                        className={`streaming-pill-btn ${resolutionFallbackMode === 'higher' && preferredResolution !== '4k' ? 'active' : ''}`}
                                        onClick={() => handleResolutionFallbackModeChange('higher')}
                                        disabled={!autoPlaySource || preferredResolution === '4k'}
                                        title={preferredResolution === '4k' ? 'Already at highest resolution (4K)' : undefined}
                                    >
                                        Higher
                                    </button>
                                </div>
                            </div>
                        </div>

                        {/* Preferred Stream Type */}
                        <div className="streaming-setting-row">
                            <div className="streaming-setting-info">
                                <span className="streaming-setting-label">Preferred stream type</span>
                                <span className="streaming-setting-subtext">
                                    Preferred stream source type
                                </span>
                            </div>
                            <div className="streaming-setting-control">
                                <div className="streaming-pill-selector">
                                    <button
                                        type="button"
                                        className={`streaming-pill-btn ${preferredStreamType === 'auto' ? 'active' : ''}`}
                                        onClick={() => handlePreferredStreamTypeChange('auto')}
                                        disabled={!autoPlaySource}
                                    >
                                        Auto
                                    </button>
                                    <button
                                        type="button"
                                        className={`streaming-pill-btn ${preferredStreamType === 'http' ? 'active' : ''}`}
                                        onClick={() => handlePreferredStreamTypeChange('http')}
                                        disabled={!autoPlaySource}
                                    >
                                        HTTP
                                    </button>
                                    <button
                                        type="button"
                                        className={`streaming-pill-btn ${preferredStreamType === 'torrent' ? 'active' : ''}`}
                                        onClick={() => handlePreferredStreamTypeChange('torrent')}
                                        disabled={!autoPlaySource}
                                    >
                                        Torrent
                                    </button>
                                </div>
                            </div>
                        </div>

                        {/* Dead Torrent Guard */}
                        <div className="streaming-setting-row">
                            <div className="streaming-setting-info">
                                <span className="streaming-setting-label">Dead torrent guard</span>
                                <span className="streaming-setting-subtext">
                                    Skip dead or low-seed torrents automatically
                                </span>
                            </div>
                            <div className="streaming-setting-control">
                                <ToggleSwitch
                                    checked={deadTorrentGuard}
                                    onChange={handleDeadTorrentGuardChange}
                                    disabled={!autoPlaySource}
                                    ariaLabel="Dead torrent guard"
                                />
                            </div>
                        </div>

                        {/* Minimum Seeders */}
                        <div className="streaming-setting-row">
                            <div className="streaming-setting-info">
                                <span className="streaming-setting-label">Minimum seeders</span>
                                <span className="streaming-setting-subtext">
                                    Minimum peers required to qualify for auto-play
                                </span>
                            </div>
                            <div className="streaming-setting-control">
                                <CustomSelect
                                    options={MIN_SEEDERS_OPTIONS}
                                    value={torrentMinSeeders}
                                    onChange={handleTorrentMinSeedersChange}
                                    disabled={!autoPlaySource}
                                    ariaLabel="Minimum seeders"
                                />
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* 3. Cache & Storage */}
            <div className="streaming-divider" />
            <div className="streaming-group">
                <div className="streaming-group-header">
                    <span className="streaming-group-icon" aria-hidden="true">
                        <HardDrive size={18} strokeWidth={1.8} />
                    </span>
                    <h3 className="streaming-group-title">Cache & Storage</h3>
                </div>

                {/* Streaming Settings Rows */}
                <div className="streaming-settings-list">
                {/* Cache size */}
                <div className="streaming-setting-row">
                    <span className="streaming-setting-label">Cache size</span>
                    <div className="streaming-setting-control">
                        <CustomSelect
                            options={CACHE_SIZES}
                            value={cacheSize}
                            onChange={handleCacheSizeChange}
                            ariaLabel="Cache size"
                        />
                    </div>
                </div>

                {/* Playback buffer (RAM based ahead cache) */}
                <div className="streaming-setting-row">
                    <div className="streaming-setting-info">
                        <span className="streaming-setting-label">Playback buffer</span>
                        <span className="streaming-setting-subtext">
                            Preloads stream data into system RAM<br />
                            instead of disk for smoother playback.
                        </span>
                    </div>
                    <div className="streaming-setting-control">
                        <CustomSelect
                            options={PLAYBACK_BUFFER_SIZES}
                            value={playbackBuffer}
                            onChange={handlePlaybackBufferChange}
                            ariaLabel="Playback buffer"
                        />
                    </div>
                </div>

                        {/* Caching drive (opens modal popup on click) */}
                        <div className="streaming-setting-row">
                            <span className="streaming-setting-label">Caching drive</span>
                            <div className="streaming-setting-control">
                                <button
                                    type="button"
                                    className="streaming-path-pill-btn"
                                    onClick={() => setIsCacheModalOpen(true)}
                                    title={cachePath || 'Managed by Core'}
                                    aria-label={`Current cache path: ${cachePath || 'Managed by Core'}. Click to change`}
                                >
                                    <span className="streaming-path-text">{cachePath || 'Managed by Core'}</span>
                                </button>
                            </div>
                        </div>

                        {/* Clear torrent disk cache */}
                        <div className="streaming-setting-row">
                            <span className="streaming-setting-label">Clear torrent cache</span>
                            <div className="streaming-setting-control">
                                <button
                                    type="button"
                                    className="streaming-path-pill-btn"
                                    onClick={() => void handleClearCache()}
                                    disabled={isClearingCache}
                                >
                                    {isClearingCache ? 'Clearing...' : cacheCleared ? 'Cleared' : 'Clear cache'}
                                </button>
                            </div>
                        </div>

                {/* Torrent profile (Optimized / Custom) */}
                <div className="streaming-setting-row">
                    <span className="streaming-setting-label">Torrent profile</span>
                    <div className="streaming-setting-control">
                        <CustomSelect
                            options={TORRENT_PROFILES}
                            value={torrentProfile}
                            onChange={handleTorrentProfileChange}
                            ariaLabel="Torrent profile"
                        />
                    </div>
                </div>

                {/* Custom BitTorrent Profile Parameters (shown when profile is Custom) */}
                {torrentProfile === 'Custom' && (
                    <div className="streaming-custom-panel">
                        <div className="streaming-custom-header">
                            <span className="streaming-custom-title">Custom BitTorrent Profile</span>
                            <span className="streaming-custom-hint">Tune peer, rate, and connection parameters</span>
                        </div>

                        {/* btMaxConnections */}
                        <div className="streaming-setting-row sub-row">
                            <div className="streaming-setting-info">
                                <span className="streaming-setting-label">Max connections</span>
                                <span className="streaming-setting-subtext">btMaxConnections</span>
                            </div>
                            <div className="streaming-setting-control">
                                <input
                                    type="number"
                                    className="streaming-custom-input"
                                    value={btMaxConnections}
                                    onChange={(e) => handleBtMaxConnectionsChange(Number(e.target.value))}
                                    onBlur={() => void updateEngineSettings({ btMaxConnections })}
                                    aria-label="Max connections (btMaxConnections)"
                                />
                            </div>
                        </div>

                        {/* btRequestTimeout */}
                        <div className="streaming-setting-row sub-row">
                            <div className="streaming-setting-info">
                                <span className="streaming-setting-label">Request timeout</span>
                                <span className="streaming-setting-subtext">btRequestTimeout (ms)</span>
                            </div>
                            <div className="streaming-setting-control">
                                <input
                                    type="number"
                                    className="streaming-custom-input"
                                    value={btRequestTimeout}
                                    onChange={(e) => handleBtRequestTimeoutChange(Number(e.target.value))}
                                    onBlur={() => void updateEngineSettings({ btRequestTimeout })}
                                    aria-label="Request timeout (btRequestTimeout)"
                                />
                            </div>
                        </div>

                        {/* btDownloadSpeedSoftLimit */}
                        <div className="streaming-setting-row sub-row">
                            <div className="streaming-setting-info">
                                <span className="streaming-setting-label">Download speed soft limit</span>
                                <span className="streaming-setting-subtext">btDownloadSpeedSoftLimit (bytes/s)</span>
                            </div>
                            <div className="streaming-setting-control">
                                <input
                                    type="number"
                                    className="streaming-custom-input wide"
                                    value={btDownloadSpeedSoftLimit}
                                    onChange={(e) => handleBtDownloadSpeedSoftLimitChange(Number(e.target.value))}
                                    onBlur={() => void updateEngineSettings({ btDownloadSpeedSoftLimit })}
                                    aria-label="Download speed soft limit (btDownloadSpeedSoftLimit)"
                                />
                            </div>
                        </div>

                        {/* btDownloadSpeedHardLimit */}
                        <div className="streaming-setting-row sub-row">
                            <div className="streaming-setting-info">
                                <span className="streaming-setting-label">Download speed hard limit</span>
                                <span className="streaming-setting-subtext">btDownloadSpeedHardLimit (bytes/s)</span>
                            </div>
                            <div className="streaming-setting-control">
                                <input
                                    type="number"
                                    className="streaming-custom-input wide"
                                    value={btDownloadSpeedHardLimit}
                                    onChange={(e) => handleBtDownloadSpeedHardLimitChange(Number(e.target.value))}
                                    onBlur={() => void updateEngineSettings({ btDownloadSpeedHardLimit })}
                                    aria-label="Download speed hard limit (btDownloadSpeedHardLimit)"
                                />
                            </div>
                        </div>

                        {/* btMinPeersForStable */}
                        <div className="streaming-setting-row sub-row">
                            <div className="streaming-setting-info">
                                <span className="streaming-setting-label">Min peers for stable</span>
                                <span className="streaming-setting-subtext">btMinPeersForStable</span>
                            </div>
                            <div className="streaming-setting-control">
                                <input
                                    type="number"
                                    className="streaming-custom-input"
                                    value={btMinPeersForStable}
                                    onChange={(e) => handleBtMinPeersForStableChange(Number(e.target.value))}
                                    onBlur={() => void updateEngineSettings({ btMinPeersForStable })}
                                    aria-label="Min peers for stable (btMinPeersForStable)"
                                />
                            </div>
                        </div>

                        {/* btUseUtp */}
                        <div className="streaming-setting-row sub-row">
                            <div className="streaming-setting-info">
                                <span className="streaming-setting-label">Use uTP protocol</span>
                                <span className="streaming-setting-subtext">btUseUtp</span>
                            </div>
                            <div className="streaming-setting-control">
                                <ToggleSwitch
                                    checked={btUseUtp}
                                    onChange={handleBtUseUtpChange}
                                    ariaLabel="Use uTP protocol (btUseUtp)"
                                />
                            </div>
                        </div>
                    </div>
                )}
                </div>
            </div>

            {/* Cache Storage Path Modal (Pure black background + crisp white border) */}
            {isCacheModalOpen && (
                <div className="streaming-modal-overlay" onClick={handleCancel}>
                    <div
                        className="streaming-modal-dialog"
                        onClick={(e) => e.stopPropagation()}
                        role="dialog"
                        aria-modal="true"
                        aria-label="Cache Storage Path"
                    >
                        <div className="streaming-modal-header">
                            <h3 className="streaming-modal-title">Cache Storage Path</h3>
                            <button
                                type="button"
                                className="streaming-modal-close-btn"
                                onClick={handleCancel}
                                aria-label="Close dialog"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <div className="streaming-modal-body">
                            {/* Current cache path without file/folder icon */}
                            <div className="streaming-modal-section">
                                <label className="streaming-modal-label">Current cache path</label>
                                <div className="streaming-current-path-box">
                                    <span className="streaming-current-path-text">{pendingPath}</span>
                                </div>
                            </div>

                            {/* Change cache path button */}
                            <div className="streaming-modal-section">
                                <button
                                    type="button"
                                    className="streaming-modal-change-path-btn"
                                    onClick={handleChangePathClick}
                                >
                                    Change cache path
                                </button>
                            </div>
                        </div>

                        {/* Modal Footer with Cancel & Save Changes buttons (only when path changed) */}
                        {pendingPath !== cachePath && (
                            <div className="streaming-modal-footer">
                                <button
                                    type="button"
                                    className="streaming-modal-btn cancel"
                                    onClick={handleCancel}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    className="streaming-modal-btn save"
                                    onClick={handleSave}
                                >
                                    Save Changes
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};
