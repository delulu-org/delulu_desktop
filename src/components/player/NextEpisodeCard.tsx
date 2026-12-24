import React, { useEffect, useRef, useState } from 'react';
import { Play, X } from 'lucide-react';
import type { EpisodeItem } from '@delulu/shell';
import './NextEpisodeCard.css';

export interface NextEpisodeCardProps {
    episode: EpisodeItem | null;
    posterPath?: string | null;
    visible: boolean;
    autoPlay: boolean;
    isPaused: boolean;
    isDrawerOpen: boolean;
    controlsVisible: boolean;
    onPlayNext: () => void;
    onDismiss: () => void;
}

const AUTOPLAY_COUNTDOWN_SEC = 8;

function formatEpisodeThumb(stillPath?: string | null, posterPath?: string | null): string | null {
    const raw = stillPath || posterPath;
    if (!raw) return null;
    if (raw.startsWith('http://') || raw.startsWith('https://')) return raw;
    return `https://image.tmdb.org/t/p/w500${raw}`;
}

export const NextEpisodeCard: React.FC<NextEpisodeCardProps> = ({
    episode,
    posterPath,
    visible,
    autoPlay,
    isPaused,
    isDrawerOpen,
    controlsVisible,
    onPlayNext,
    onDismiss,
}) => {
    const episodeKey = episode ? `${episode.season_number}:${episode.episode_number}` : '';
    const [countdown, setCountdown] = useState<number>(AUTOPLAY_COUNTDOWN_SEC);
    const onPlayNextRef = useRef(onPlayNext);
    onPlayNextRef.current = onPlayNext;
    const triggeredRef = useRef(false);

    useEffect(() => {
        triggeredRef.current = false;
        setCountdown(AUTOPLAY_COUNTDOWN_SEC);
    }, [visible, episodeKey, autoPlay]);

    useEffect(() => {
        if (!visible || !autoPlay || !episode || isPaused || isDrawerOpen) return;
        if (countdown <= 0) {
            if (!triggeredRef.current) {
                triggeredRef.current = true;
                onPlayNextRef.current();
            }
            return;
        }
        const timer = window.setTimeout(() => {
            setCountdown((c) => Math.max(0, c - 1));
        }, 1_000);
        return () => window.clearTimeout(timer);
    }, [visible, autoPlay, episode, isPaused, isDrawerOpen, countdown]);

    if (!visible || !episode) return null;

    const thumbUrl = formatEpisodeThumb(episode.still_path, posterPath);
    const epCode = `S${String(episode.season_number).padStart(2, '0')}E${String(
        episode.episode_number
    ).padStart(2, '0')}`;
    const progressPct = autoPlay
        ? Math.max(0, Math.min(100, ((AUTOPLAY_COUNTDOWN_SEC - countdown) / AUTOPLAY_COUNTDOWN_SEC) * 100))
        : 0;

    return (
        <div
            role="region"
            className={`player-next-ep-card ${controlsVisible ? 'is-hud-up' : ''}`}
            aria-label="Next Episode"
            onClick={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
        >
            <div className="player-next-ep-top">
                <div className="player-next-ep-thumb">
                    {thumbUrl ? (
                        <img src={thumbUrl} alt={episode.name || epCode} decoding="async" />
                    ) : (
                        <div className="player-next-ep-thumb-fallback">{epCode}</div>
                    )}
                </div>
                <div className="player-next-ep-meta">
                    <span className="player-next-ep-eyebrow">
                        {autoPlay
                            ? isPaused
                                ? 'Up Next · Paused'
                                : `Playing next in ${countdown}s`
                            : 'Up Next'}
                    </span>
                    <span className="player-next-ep-title" title={`${epCode} · ${episode.name || ''}`}>
                        {epCode}
                        {episode.name ? ` · ${episode.name}` : ''}
                    </span>
                </div>
                <button
                    type="button"
                    className="player-next-ep-dismiss"
                    onClick={(e) => {
                        e.currentTarget.blur();
                        onDismiss();
                    }}
                    title="Dismiss"
                    aria-label="Dismiss Next Episode"
                >
                    <X size={15} />
                </button>
            </div>

            <div className="player-next-ep-actions">
                <button
                    type="button"
                    className="player-next-ep-play-btn"
                    onClick={(e) => {
                        e.currentTarget.blur();
                        if (!triggeredRef.current) {
                            triggeredRef.current = true;
                            onPlayNext();
                        }
                    }}
                >
                    {autoPlay && (
                        <span
                            className="player-next-ep-play-fill"
                            style={{ width: `${progressPct}%` }}
                            aria-hidden="true"
                        />
                    )}
                    <Play size={14} fill="currentColor" className="player-next-ep-play-icon" />
                    <span className="player-next-ep-play-label">Play Now</span>
                </button>
            </div>
        </div>
    );
};
