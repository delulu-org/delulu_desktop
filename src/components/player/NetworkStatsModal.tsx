// ============================================================================
// Delulu Desktop - Network & Stream Stats Modal
// Live WebSocket torrent swarm telemetry (peers, speed, download progress)
// ============================================================================

import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { motion } from 'framer-motion';
import { delulu, type TorrentStats } from '@delulu/shell';
import './NetworkStatsModal.css';

interface NetworkStatsModalProps {
    infoHash: string;
    isOpen?: boolean;
    onClose: () => void;
}

function formatRate(bps: number): string {
    if (!Number.isFinite(bps) || bps <= 0) return '0 KB/s';
    if (bps >= 1024 * 1024) {
        return `${(bps / (1024 * 1024)).toFixed(2)} MB/s`;
    }
    return `${Math.round(bps / 1024)} KB/s`;
}

export const NetworkStatsModal: React.FC<NetworkStatsModalProps> = ({
    infoHash,
    isOpen = true,
    onClose,
}) => {
    const [stats, setStats] = useState<TorrentStats | null>(null);

    useEffect(() => {
        const cleanHash = infoHash.trim().toLowerCase();
        if (!isOpen || !cleanHash) {
            setStats(null);
            return;
        }

        let cancelled = false;
        setStats(null);

        void delulu.core.torrent
            .subscribeStats(cleanHash, (next) => {
                if (cancelled) return;
                if (next.info_hash?.toLowerCase() === cleanHash) {
                    setStats(next);
                }
            })
            .catch((err) => {
                if (!cancelled) {
                    console.warn('[NetworkStatsModal] WS telemetry subscribe failed:', err);
                }
            });

        return () => {
            cancelled = true;
            void delulu.core.torrent.unsubscribeStats().catch(() => {});
        };
    }, [isOpen, infoHash]);

    // Handle ESC key
    useEffect(() => {
        if (!isOpen) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                e.stopPropagation();
                onClose();
            }
        };
        window.addEventListener('keydown', handleKeyDown, true);
        return () => window.removeEventListener('keydown', handleKeyDown, true);
    }, [isOpen, onClose]);

    if (!isOpen) return null;

    return (
        <motion.div
            className="network-stats-panel"
            onClick={(e) => e.stopPropagation()}
            onWheel={(e) => e.stopPropagation()}
            initial={{ opacity: 0, y: 8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
        >
            <button
                type="button"
                className="network-stats-close"
                onClick={onClose}
                title="Close"
                aria-label="Close"
            >
                <X size={22} />
            </button>
            <div className="network-stats-content">
                <h4 className="network-stats-title">Stream Stats</h4>
                <div className="network-stats-grid">
                    <div className="network-stat-col">
                        <span className="network-stat-label">Peers</span>
                        <span className="network-stat-val">{stats?.peers ?? 0}</span>
                    </div>
                    <div className="network-stat-col">
                        <span className="network-stat-label">Download</span>
                        <span className="network-stat-val">
                            {formatRate(stats?.download_speed_bps ?? 0)}
                        </span>
                    </div>
                    <div className="network-stat-col">
                        <span className="network-stat-label">Upload</span>
                        <span className="network-stat-val">
                            {formatRate(stats?.upload_speed_bps ?? 0)}
                        </span>
                    </div>
                    <div className="network-stat-col">
                        <span className="network-stat-label">Completed</span>
                        <span className="network-stat-val">
                            {`${(stats?.progress_percent ?? 0).toFixed(1)} %`}
                        </span>
                    </div>
                </div>
            </div>
        </motion.div>
    );
};
