// ============================================================================
// Delulu Desktop - Audio Tracks Modal Component
// Matching D:\Frame\Frame architecture & Audio Device surface (width: 360px)
// Stremio-aligned language normalization, specs parsing & hover marquee
// ============================================================================

import React, { useEffect, useState, useRef, memo } from 'react';
import { X } from 'lucide-react';
import { motion } from 'framer-motion';
import { usePlayerStore } from '../../store/usePlayerStore';
import { normalizeLanguage } from '../../utils/languages';
import './AudioTracksModal.css';

function formatAudioChannels(channels?: number | null): string | null {
    if (!channels) return null;
    if (channels === 1) return 'Mono';
    if (channels === 2) return 'Stereo';
    if (channels === 6) return '5.1 Surround';
    if (channels === 8) return '7.1 Surround';
    return `${channels} Ch`;
}

function parseAudioMetadata(title: string | undefined): {
    source: string | null;
    isAtmos: boolean;
    isCommentary: boolean;
    bitrate: string | null;
} {
    const meta = {
        source: null as string | null,
        isAtmos: false,
        isCommentary: false,
        bitrate: null as string | null,
    };

    if (!title) return meta;
    const upper = title.toUpperCase();

    if (upper.includes('ATMOS')) meta.isAtmos = true;
    if (upper.includes('COMMENTARY') || upper.includes('COMM')) meta.isCommentary = true;

    // Platform Sources
    if (upper.includes('AMZN') || upper.includes('AMAZON')) meta.source = 'AMZN';
    else if (upper.includes('NF') || upper.includes('NETFLIX')) meta.source = 'NETFLIX';
    else if (upper.includes('MAX') || upper.includes('HBO')) meta.source = 'MAX';
    else if (upper.includes('DSNP') || upper.includes('DISNEY')) meta.source = 'DISNEY+';
    else if (upper.includes('HULU')) meta.source = 'HULU';
    else if (upper.includes('ATVP') || upper.includes('APPLE')) meta.source = 'APPLE TV+';

    // Bitrate
    const bitrateMatch = title.match(/(\d+)\s*(kbps)/i);
    if (bitrateMatch) {
        meta.bitrate = `${bitrateMatch[1]} Kbps`;
    }

    return meta;
}

const MarqueeText: React.FC<{ text: string }> = memo(function MarqueeText({ text }) {
    const containerRef = useRef<HTMLDivElement>(null);
    const textRef = useRef<HTMLSpanElement>(null);
    const [isOverflowing, setIsOverflowing] = useState(false);
    const [overflowDist, setOverflowDist] = useState(0);

    const handleMouseEnter = () => {
        if (containerRef.current && textRef.current) {
            const containerW = containerRef.current.clientWidth;
            const textW = textRef.current.scrollWidth;
            if (textW > containerW + 1) {
                setIsOverflowing(true);
                setOverflowDist(textW - containerW);
            }
        }
    };

    const durSeconds = Math.max(3.5, 2.5 + overflowDist / 35);

    return (
        <div
            ref={containerRef}
            className={`delulu-marquee-text-wrap ${isOverflowing ? 'is-overflowing' : ''}`}
            onMouseEnter={handleMouseEnter}
            style={
                isOverflowing
                    ? ({
                          '--marquee-dist': `${overflowDist + 12}px`,
                          '--marquee-dur': `${durSeconds}s`,
                      } as React.CSSProperties)
                    : undefined
            }
        >
            <span ref={textRef} className="delulu-marquee-text-content">
                {text}
            </span>
        </div>
    );
});

const MarqueeSpecs: React.FC<{ specs: string[] }> = memo(function MarqueeSpecs({ specs }) {
    const containerRef = useRef<HTMLDivElement>(null);
    const textRef = useRef<HTMLDivElement>(null);
    const [isOverflowing, setIsOverflowing] = useState(false);

    const handleMouseEnter = () => {
        if (containerRef.current && textRef.current) {
            setIsOverflowing(textRef.current.scrollWidth > containerRef.current.clientWidth + 1);
        }
    };

    if (specs.length === 0) return null;

    return (
        <div
            ref={containerRef}
            className={`delulu-specs-marquee-container ${isOverflowing ? 'is-overflowing' : ''}`}
            onMouseEnter={handleMouseEnter}
        >
            <div className={`delulu-marquee-track ${isOverflowing ? 'can-scroll' : ''}`}>
                <div ref={textRef} className="delulu-marquee-group">
                    {specs.map((spec, idx) => (
                        <React.Fragment key={idx}>
                            {idx > 0 && <span className="delulu-audio-sep" />}
                            <span className="delulu-audio-spec-text">{spec}</span>
                        </React.Fragment>
                    ))}
                    {isOverflowing && <span className="delulu-marquee-gap" />}
                </div>
                {isOverflowing && (
                    <div className="delulu-marquee-group" aria-hidden="true">
                        {specs.map((spec, idx) => (
                            <React.Fragment key={idx}>
                                {idx > 0 && <span className="delulu-audio-sep" />}
                                <span className="delulu-audio-spec-text">{spec}</span>
                            </React.Fragment>
                        ))}
                        <span className="delulu-marquee-gap" />
                    </div>
                )}
            </div>
        </div>
    );
});

interface AudioTracksModalProps {
    isOpen?: boolean;
    onClose: () => void;
}

export const AudioTracksModal: React.FC<AudioTracksModalProps> = ({ isOpen = true, onClose }) => {
    const audioTracks = usePlayerStore((s) => s.audioTracks);
    const activeAudioTrackId = usePlayerStore((s) => s.activeAudioTrackId);
    const setAudioTrack = usePlayerStore((s) => s.setAudioTrack);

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
            className="frame-audio-tracks-panel"
            onClick={(e) => e.stopPropagation()}
            onWheel={(e) => e.stopPropagation()}
            initial={{ opacity: 0, y: 8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
        >
            <button
                type="button"
                className="frame-audio-tracks-close"
                onClick={onClose}
                title="Close"
                aria-label="Close"
            >
                <X size={20} />
            </button>
            <div className="frame-audio-tracks-column">
                <h4 className="frame-audio-tracks-title">Audio Tracks</h4>
                <div className="frame-audio-tracks-scroll">
                    {audioTracks.map((track) => {
                        const isSelected = activeAudioTrackId !== null ? track.id === activeAudioTrackId : Boolean(track.selected);
                        const meta = parseAudioMetadata(track.title || undefined);
                        const norm = normalizeLanguage(track.lang, track.title);
                        const langLabel =
                            norm.name !== 'Unknown'
                                ? norm.name
                                : track.title || `Track ${track.id}`;
                        const channelsLabel = formatAudioChannels(track.channels);
                        const specs = [
                            meta.source,
                            meta.isAtmos ? 'ATMOS' : null,
                            meta.bitrate,
                            track.codec ? track.codec.toUpperCase() : null,
                            channelsLabel,
                        ].filter((s): s is string => Boolean(s));

                        return (
                            <button
                                key={track.id}
                                type="button"
                                className={`frame-audio-track-btn ${isSelected ? 'is-active' : ''}`}
                                onClick={() => {
                                    setAudioTrack(track.id);
                                }}
                            >
                                <div className="delulu-audio-meta">
                                    <MarqueeText
                                        text={`${langLabel}${meta.isCommentary ? ' (Commentary)' : ''}`}
                                    />
                                    <MarqueeSpecs specs={specs} />
                                </div>
                                {isSelected && <span className="delulu-audio-dot" />}
                            </button>
                        );
                    })}
                    {audioTracks.length === 0 && (
                        <div className="frame-audio-empty">No audio tracks detected</div>
                    )}
                </div>
            </div>
        </motion.div>
    );
};

// Aliases as requested
export const AudioTracks = AudioTracksModal;
export const audioTracks = AudioTracksModal;
export default AudioTracksModal;
