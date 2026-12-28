import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import type { VideoTrackItem } from '@delulu/shell';
import { usePlayerStore } from '../../store/usePlayerStore';
import './AudioTracksModal.css';

interface VideoQualityModalProps {
    onClose: () => void;
}

function formatQualityTitle(track: VideoTrackItem): string {
    const w = track.width ?? 0;
    const h = track.height ?? 0;
    if (w >= 3840 || h >= 2160) return '2160p 4K';
    if (w >= 2560 || h >= 1440) return '1440p QHD';
    if (w >= 1920 || h >= 1080) return '1080p HD';
    if (w >= 1280 || h >= 720) return '720p HD';
    if (w >= 854 || h >= 480) return '480p';
    if (w >= 640 || h >= 360) return '360p';
    if (w >= 426 || h >= 240) return '240p';
    if (w >= 256 || h >= 144) return '144p';
    if (h > 0) return `${h}p`;
    return track.title || `Quality ${track.id}`;
}

function formatCodec(codec?: string | null): string | null {
    if (!codec) return null;
    const c = codec.toLowerCase();
    if (c.includes('av1') || c.includes('av01')) return 'AV1';
    if (c.includes('hevc') || c.includes('h265') || c.includes('h.265')) return 'HEVC';
    if (c.includes('h264') || c.includes('h.264') || c.includes('avc')) return 'H.264';
    if (c.includes('vp9')) return 'VP9';
    if (c.includes('vp8')) return 'VP8';
    return codec.toUpperCase();
}

function formatBitrate(bps?: number | null): string | null {
    if (!bps || bps <= 0) return null;
    if (bps >= 1_000_000) return `${(bps / 1_000_000).toFixed(1)} Mbps`;
    return `${Math.round(bps / 1000)} kbps`;
}

export const VideoQualityModal: React.FC<VideoQualityModalProps> = ({ onClose }) => {
    const videoTracks = usePlayerStore((s) => s.videoTracks);
    const activeVideoTrackId = usePlayerStore((s) => s.activeVideoTrackId);
    const setVideoTrack = usePlayerStore((s) => s.setVideoTrack);

    const sortedTracks = useMemo(
        () =>
            [...videoTracks].sort((a, b) => {
                const hDiff = (b.height ?? 0) - (a.height ?? 0);
                if (hDiff !== 0) return hDiff;
                return (b.bitrate ?? 0) - (a.bitrate ?? 0);
            }),
        [videoTracks]
    );

    return (
        <motion.div
            className="frame-audio-tracks-panel"
            initial={{ opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 450, damping: 32, mass: 0.8 }}
            onClick={(e) => e.stopPropagation()}
        >
            <button
                type="button"
                className="frame-audio-tracks-close"
                onClick={onClose}
                aria-label="Close Video Quality"
            >
                <X size={16} />
            </button>

            <div className="frame-audio-tracks-column">
                <div className="frame-audio-tracks-title">Quality</div>
                <div className="frame-audio-tracks-scroll">
                    {sortedTracks.map((track) => {
                        const isSelected = activeVideoTrackId === track.id;
                        const metaParts: string[] = [];
                        if (track.width && track.height) {
                            metaParts.push(`${track.width}x${track.height}`);
                        }
                        const codecLabel = formatCodec(track.codec);
                        if (codecLabel) {
                            metaParts.push(codecLabel);
                        }
                        const bitrateLabel = formatBitrate(track.bitrate);
                        if (bitrateLabel) {
                            metaParts.push(bitrateLabel);
                        }

                        return (
                            <button
                                key={track.id}
                                type="button"
                                className={`frame-audio-track-btn ${isSelected ? 'is-active' : ''}`}
                                onClick={() => {
                                    setVideoTrack(track.id);
                                    onClose();
                                }}
                            >
                                <div className="delulu-audio-info">
                                    <span className="delulu-audio-name">{formatQualityTitle(track)}</span>
                                    {metaParts.length > 0 && (
                                        <span className="delulu-audio-meta">{metaParts.join(' • ')}</span>
                                    )}
                                </div>
                                {isSelected && <span className="delulu-audio-dot" />}
                            </button>
                        );
                    })}
                </div>
            </div>
        </motion.div>
    );
};
