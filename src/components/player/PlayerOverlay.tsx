// ============================================================================
// Delulu Desktop - Player Overlay Component
// Native Direct3D 11 Underlay with Transparent React HUD Overlay
// ============================================================================

import React, { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import {
    Play,
    Pause,
    RotateCcw,
    RotateCw,
    Volume2,
    VolumeX,
    Maximize,
    Minimize,
    ChevronLeft,
    Headphones,
    Activity,
    Subtitles,
    AudioLines,
    SlidersHorizontal,
} from 'lucide-react';
import { DefaultNav } from '../nav/default_nav/DefaultNav';
import { usePlayerStore } from '../../store/usePlayerStore';
import { useStreamStore } from '../../store/useStreamStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { useWindowMinimized } from '../../hooks/useWindowMinimized';
import { extractStreamBadges } from './streamBadges';
import { delulu } from '@delulu/shell';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { AnimatePresence } from 'framer-motion';
import { showToast, useToastStore } from '../toast';
import { LogoLoader } from './LogoLoader';
import { PlayerProgressBar } from './PlayerProgressBar';
import { PlayerVolumeHud, type VolumeHudState } from './PlayerVolumeHud';
import { PlayerZoomHud } from './PlayerZoomHud';
import { PlayerSeekHud, type SeekHudState } from './PlayerSeekHud';
import { PlayerDrawer } from './PlayerDrawer';
import { AudioDeviceModal } from './AudioDeviceModal';
import { AudioTracksModal } from './AudioTracksModal';
import { VideoQualityModal } from './VideoQualityModal';
import { SubtitleModal } from './SubtitleModal';
import { NetworkStatsModal } from './NetworkStatsModal';
import { VirtualCurveButton } from './VirtualCurveButton';
import { PlayerContextMenu } from './PlayerContextMenu';
import { SkipSegmentPill } from './SkipSegmentPill';
import { NextEpisodeCard } from './NextEpisodeCard';
import {
    evaluateNextEpisodeDecision,
    resolveActiveSkipPill,
    type ActiveSkipPill,
} from '../../utils/delulu-skip';
import {
    prefetchNextEpisodeStreams,
    shouldPrefetchNextEpisode,
} from '../../utils/prefetch-next';
import './PlayerOverlay.css';

function formatTime(totalSeconds: number): string {
    if (isNaN(totalSeconds) || totalSeconds < 0) return '0:00';
    const total = Math.floor(totalSeconds);
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = total % 60;

    const pad = (n: number) => n.toString().padStart(2, '0');

    if (hours > 0) {
        return `${hours}:${pad(minutes)}:${pad(seconds)}`;
    }
    return `${minutes}:${pad(seconds)}`;
}

function formatImageUrl(path?: string | null): string | undefined {
    if (!path) return undefined;
    if (path.startsWith('http://') || path.startsWith('https://')) return path;
    return `https://image.tmdb.org/t/p/original${path}`;
}

export const PlayerOverlay: React.FC = () => {
    const isOpen = usePlayerStore((s) => s.isOpen);
    const isVideoReady = usePlayerStore((s) => s.isVideoReady);
    const backdropPath = usePlayerStore((s) => s.backdropPath);
    const logoUrl = usePlayerStore((s) => s.logoUrl);
    const isPlaying = usePlayerStore((s) => s.isPlaying);
    const isBuffering = usePlayerStore((s) => s.isBuffering);
    const isEnded = usePlayerStore((s) => s.isEnded);
    const currentTime = usePlayerStore((s) => s.currentTime);
    const bufferedTime = usePlayerStore((s) => s.bufferedTime);
    const duration = usePlayerStore((s) => s.duration);
    const volume = usePlayerStore((s) => s.volume);
    const mediaTitle = usePlayerStore((s) => s.mediaTitle);
    const mediaSubtitle = usePlayerStore((s) => s.mediaSubtitle);
    const mediaType = usePlayerStore((s) => s.mediaType);
    const tmdbId = usePlayerStore((s) => s.tmdbId);
    const posterPath = usePlayerStore((s) => s.posterPath);
    const skipData = usePlayerStore((s) => s.skipData);
    const nextEpisode = usePlayerStore((s) => s.nextEpisode);
    const dismissedSkipKeys = usePlayerStore((s) => s.dismissedSkipKeys);
    const isNextEpisodeDismissed = usePlayerStore((s) => s.isNextEpisodeDismissed);
    const dismissSkipSegment = usePlayerStore((s) => s.dismissSkipSegment);
    const dismissNextEpisode = usePlayerStore((s) => s.dismissNextEpisode);
    const playNextEpisode = usePlayerStore((s) => s.playNextEpisode);
    const streamMetadata = usePlayerStore((s) => s.streamMetadata);
    const seekTime = useSettingsStore((s) => s.seekTime);
    const shiftSeekTime = useSettingsStore((s) => s.shiftSeekTime);
    const pauseWhenMinimized = useSettingsStore((s) => s.pauseWhenMinimized);
    const autoplayNextEpisode = useSettingsStore((s) => s.preferences.autoplay_next_episode);
    const prefetchNextEpisode = useSettingsStore((s) => s.preferences.prefetch_next_episode);
    const nextEpisodeToast = useSettingsStore((s) => s.preferences.next_episode_toast);

    const togglePlayPause = usePlayerStore((s) => s.togglePlayPause);
    const seek = usePlayerStore((s) => s.seek);
    const setVolume = usePlayerStore((s) => s.setVolume);
    const setPlayerZoom = usePlayerStore((s) => s.setPlayerZoom);
    const zoom = usePlayerStore((s) => s.zoom);
    const closePlayer = usePlayerStore((s) => s.closePlayer);
    const audioTracks = usePlayerStore((s) => s.audioTracks);
    const videoTracks = usePlayerStore((s) => s.videoTracks);
    const subtitles = usePlayerStore((s) => s.subtitles);
    const isResolvingSubtitles = usePlayerStore((s) => s.isResolvingSubtitles);
    const fallbackNotification = useStreamStore((s) => s.fallbackNotification);

    const [isUserActive, setIsUserActive] = useState<boolean>(true);
    const [isFullscreen, setIsFullscreen] = useState<boolean>(Boolean(document.fullscreenElement));
    const [isMuted, setIsMuted] = useState<boolean>(false);
    const [prevVolume, setPrevVolume] = useState<number>(100);
    const [activeModal, setActiveModal] = useState<'audio' | 'audioTracks' | 'quality' | 'stats' | 'subtitles' | null>(null);
    const [isCurvedDisplay, setIsCurvedDisplay] = useState<boolean>(false);
    const [speed, setSpeed] = useState<number>(1.0);
    const [aspectRatio, setAspectRatio] = useState<string>('-1');
    const [rotate, setRotate] = useState<number>(0);
    const [deinterlace, setDeinterlace] = useState<boolean>(false);
    const [isNormalizingAudio, setIsNormalizingAudio] = useState<boolean>(false);

    const [contextMenuPos, setContextMenuPos] = useState<{ x: number; y: number } | null>(null);
    const contextMenuPosRef = useRef<{ x: number; y: number } | null>(null);
    contextMenuPosRef.current = contextMenuPos;
    const lastContextMenuDismissTimeRef = useRef<number>(0);

    // Sync audio normalization state directly from MPV whenever the context menu opens.
    useEffect(() => {
        if (!contextMenuPos) return;
        let cancelled = false;
        void delulu.player
            .getMetadata()
            .then((meta) => {
                if (!cancelled) {
                    setIsNormalizingAudio(Boolean(meta.audioNormalized ?? meta.audio_normalized));
                }
            })
            .catch(() => {});
        return () => {
            cancelled = true;
        };
    }, [contextMenuPos]);

    const isDrawerOpen = useStreamStore((s) => s.isDrawerOpen);
    const setDrawerOpen = useStreamStore((s) => s.setDrawerOpen);
    const isSourcePickerOpen = useStreamStore((s) => s.isSourcePickerOpen);
    const isTrailer = usePlayerStore((s) => s.isTrailer);
    const currentStream = useStreamStore((s) => s.currentStream);
    const torrentInfoHash =
        !isTrailer && currentStream?.stream_type === 'torrent' && currentStream.info_hash
            ? currentStream.info_hash.trim().toLowerCase()
            : null;
    const isTorrentStream = torrentInfoHash !== null;

    const canShowSubtitles = !isTrailer && (subtitles.length > 0 || isResolvingSubtitles);
    const canShowVideoQuality = videoTracks.length > 1;

    // Close modals if their backing data disappears (e.g. non-torrent stream, no subtitles, single quality)
    useEffect(() => {
        if (
            (!isTorrentStream && activeModal === 'stats') ||
            (!canShowSubtitles && activeModal === 'subtitles') ||
            (!canShowVideoQuality && activeModal === 'quality')
        ) {
            setActiveModal(null);
        }
    }, [isTorrentStream, canShowSubtitles, canShowVideoQuality, activeModal]);

    // Mutual exclusion: Close footer modals & context menu when drawer or source picker opens
    useEffect(() => {
        if (isDrawerOpen || isSourcePickerOpen) {
            setActiveModal(null);
            setContextMenuPos(null);
        }
    }, [isDrawerOpen, isSourcePickerOpen]);

    // Mutual exclusion: Close drawer & context menu when any footer modal opens
    useEffect(() => {
        if (activeModal) {
            setDrawerOpen(false);
            setContextMenuPos(null);
        }
    }, [activeModal, setDrawerOpen]);

    // Forget per-session audio, shader, and context-menu state when the player closes
    useEffect(() => {
        if (!isOpen) {
            if (pendingSeekTimerRef.current) {
                window.clearTimeout(pendingSeekTimerRef.current);
                pendingSeekTimerRef.current = null;
            }
            seekBaseTimeRef.current = null;
            pendingSeekDeltaRef.current = 0;
            seekResumeRef.current = false;
            setIsMuted(false);
            setPrevVolume(100);
            setActiveModal(null);
            setContextMenuPos(null);
            setIsCurvedDisplay(false);
            setSpeed(1.0);
            setAspectRatio('-1');
            setRotate(0);
            setDeinterlace(false);
            setIsNormalizingAudio(false);
            useToastStore.getState().clearToast();
        }
    }, [isOpen]);

    const [isTransitionedReady, setIsTransitionedReady] = useState<boolean>(false);
    const readyTimerRef = useRef<number | null>(null);

    // 250ms transition delay strictly for initial file load (until first frame settles in Direct3D)
    // Once settled, the backdrop guard stays faded out so seeking or buffering never re-shows the backdrop
    useEffect(() => {
        if (!isOpen || !isVideoReady) {
            setIsTransitionedReady(false);
            if (readyTimerRef.current) {
                clearTimeout(readyTimerRef.current);
                readyTimerRef.current = null;
            }
            return;
        }

        if (isVideoReady && !isTransitionedReady) {
            readyTimerRef.current = window.setTimeout(() => {
                setIsTransitionedReady(true);
            }, 250);
        }

        return () => {
            if (readyTimerRef.current) {
                clearTimeout(readyTimerRef.current);
                readyTimerRef.current = null;
            }
        };
    }, [isOpen, isVideoReady, isTransitionedReady]);

    const [showBuffering, setShowBuffering] = useState<boolean>(false);
    const bufferingTimerRef = useRef<number | null>(null);

    // Stremio-identical True Buffering:
    // A 120ms debounce prevents instantaneous seek operations in already-buffered space (<100ms)
    // from flashing the loader, while showing it promptly during real demuxer cache starve or unbuffered seeks.
    useEffect(() => {
        if (!isOpen) {
            setShowBuffering(false);
            if (bufferingTimerRef.current) {
                clearTimeout(bufferingTimerRef.current);
                bufferingTimerRef.current = null;
            }
            return;
        }

        if (isBuffering) {
            if (bufferingTimerRef.current) clearTimeout(bufferingTimerRef.current);
            bufferingTimerRef.current = window.setTimeout(() => {
                setShowBuffering(true);
            }, 120);
        } else {
            if (bufferingTimerRef.current) {
                clearTimeout(bufferingTimerRef.current);
                bufferingTimerRef.current = null;
            }
            setShowBuffering(false);
        }

        return () => {
            if (bufferingTimerRef.current) {
                clearTimeout(bufferingTimerRef.current);
                bufferingTimerRef.current = null;
            }
        };
    }, [isOpen, isBuffering]);

    const activityTimerRef = useRef<number | null>(null);

    // Title & Marquee overflow detection (same UX as Frame)
    // Normalizes "Official Trailer" to "Trailer" as requested
    const displayTitle = useMemo(() => {
        let title = (mediaTitle || '').replace(/\s*[-·]\s*Official\s+Trailer/i, '').trim();
        let sub = (mediaSubtitle || '').replace(/Official\s+Trailer/i, 'Trailer').trim();
        if (sub) {
            return `${title} · ${sub}`;
        }
        return title;
    }, [mediaTitle, mediaSubtitle]);

    const [isTitleOverflowing, setIsTitleOverflowing] = useState(false);
    const [titleOverflowDist, setTitleOverflowDist] = useState(0);
    const titleContainerRef = useRef<HTMLDivElement>(null);
    const titleTextRef = useRef<HTMLSpanElement>(null);

    const checkTitleOverflow = useCallback(() => {
        if (titleContainerRef.current && titleTextRef.current) {
            const containerW = titleContainerRef.current.clientWidth;
            const textW = titleTextRef.current.scrollWidth;
            if (textW > containerW + 1) {
                setIsTitleOverflowing(true);
                setTitleOverflowDist(textW - containerW);
            } else {
                setIsTitleOverflowing(false);
                setTitleOverflowDist(0);
            }
        }
    }, []);

    useEffect(() => {
        checkTitleOverflow();
        if (typeof ResizeObserver !== 'undefined' && titleContainerRef.current) {
            const ro = new ResizeObserver(checkTitleOverflow);
            ro.observe(titleContainerRef.current);
            return () => ro.disconnect();
        }
        window.addEventListener('resize', checkTitleOverflow);
        return () => window.removeEventListener('resize', checkTitleOverflow);
    }, [displayTitle, checkTitleOverflow]);

    const titleMarqueeDuration = useMemo(() => {
        if (titleOverflowDist <= 0) return 4;
        return Math.max(3.5, Math.min(12, (titleOverflowDist / 38) * 2 + 1.5));
    }, [titleOverflowDist]);

    // Metadata Badges directly from hardware MPV engine
    const streamBadges = useMemo(() => {
        return extractStreamBadges(streamMetadata);
    }, [streamMetadata]);

    // Keep fullscreen state in sync via native window events and resize listener (Frame matching engine)
    const syncFullscreen = useCallback(async () => {
        try {
            const fs = await delulu.window.isFullscreen();
            setIsFullscreen(fs);
        } catch {
            try {
                const fs = await getCurrentWindow().isFullscreen();
                setIsFullscreen(fs);
            } catch {
                setIsFullscreen(Boolean(document.fullscreenElement));
            }
        }
    }, []);

    useEffect(() => {
        syncFullscreen();

        let cancelled = false;
        let unlistenFs: (() => void) | undefined;
        delulu.window
            .onFullscreenChanged((isFs) => {
                setIsFullscreen(isFs);
            })
            .then((fn) => {
                if (cancelled) fn();
                else unlistenFs = fn;
            })
            .catch(() => {});

        let resizeTimer: number | null = null;
        const handleResize = () => {
            if (resizeTimer) window.clearTimeout(resizeTimer);
            resizeTimer = window.setTimeout(() => {
                syncFullscreen();
            }, 150);
        };

        window.addEventListener('resize', handleResize);
        return () => {
            cancelled = true;
            unlistenFs?.();
            window.removeEventListener('resize', handleResize);
            if (resizeTimer) window.clearTimeout(resizeTimer);
        };
    }, [syncFullscreen]);

    // Pause when minimized (shared window signal; Tauri has no minimize event).
    const isMinimized = useWindowMinimized();
    const pausedByMinimizeRef = useRef(false);
    useEffect(() => {
        if (!isOpen || !pauseWhenMinimized) return;

        if (isMinimized) {
            if (pausedByMinimizeRef.current) return;
            if (usePlayerStore.getState().isPlaying) {
                pausedByMinimizeRef.current = true;
                delulu.player.pause().catch(() => {});
            }
        } else if (pausedByMinimizeRef.current) {
            pausedByMinimizeRef.current = false;
            delulu.player.play().catch(() => {});
        }
    }, [isOpen, pauseWhenMinimized, isMinimized]);

    // Activity timer for auto-hiding controls
    const resetActivity = useCallback(() => {
        setIsUserActive(true);
        if (activityTimerRef.current) {
            window.clearTimeout(activityTimerRef.current);
        }
        activityTimerRef.current = window.setTimeout(() => {
            if (usePlayerStore.getState().isPlaying && !contextMenuPosRef.current) {
                setIsUserActive(false);
            }
        }, 3500);
    }, []);

    const handleCloseContextMenu = useCallback(() => {
        lastContextMenuDismissTimeRef.current = Date.now();
        setContextMenuPos(null);
        resetActivity();
    }, [resetActivity]);

    useEffect(() => {
        if (!isOpen) return;

        resetActivity();

        const handleMouseMove = () => resetActivity();
        window.addEventListener('mousemove', handleMouseMove);

        return () => {
            window.removeEventListener('mousemove', handleMouseMove);
            if (activityTimerRef.current) {
                window.clearTimeout(activityTimerRef.current);
            }
        };
    }, [isOpen, resetActivity]);

    const handleToggleCurved = useCallback(async () => {
        setActiveModal(null);
        const next = !isCurvedDisplay;
        try {
            await delulu.player.toggleCurvedDisplay(next);
            setIsCurvedDisplay(next);
        } catch (err) {
            console.error('Failed to toggle curved display:', err);
        }
        resetActivity();
    }, [isCurvedDisplay, resetActivity]);

    // ─── Volume Adjustment & Glassmorphism HUD (Boost up to 150%) ──────────
    const [volumeHud, setVolumeHud] = useState<VolumeHudState | null>(null);
    const volumeHudTimeoutRef = useRef<number | null>(null);

    const showVolumeHud = useCallback((level: number, muted: boolean) => {
        setVolumeHud({ level, muted });
        if (volumeHudTimeoutRef.current) window.clearTimeout(volumeHudTimeoutRef.current);
        volumeHudTimeoutRef.current = window.setTimeout(() => {
            setVolumeHud(null);
        }, 850);
    }, []);

    // ─── Zoom HUD (Ctrl+Scroll) ─────────────────────────────────────────────
    const [zoomHud, setZoomHud] = useState<number | null>(null);
    const zoomHudTimeoutRef = useRef<number | null>(null);

    const showZoomHud = useCallback((level: number) => {
        setZoomHud(level);
        if (zoomHudTimeoutRef.current) window.clearTimeout(zoomHudTimeoutRef.current);
        zoomHudTimeoutRef.current = window.setTimeout(() => {
            setZoomHud(null);
        }, 850);
    }, []);

    const resetZoom = useCallback(() => {
        setPlayerZoom(0);
        showZoomHud(0);
    }, [setPlayerZoom, showZoomHud]);

    const setZoomScale = useCallback(
        (scale: number) => {
            if (scale <= 1.0) {
                resetZoom();
                return;
            }
            const log2Zoom = Math.log2(scale);
            setPlayerZoom(log2Zoom);
            showZoomHud(log2Zoom);
        },
        [resetZoom, setPlayerZoom, showZoomHud]
    );

    const adjustVolume = useCallback(
        (delta: number) => {
            if (isMuted && delta > 0) {
                setIsMuted(false);
            }
            const current = isMuted ? 0 : volume;
            const next = Math.max(0, Math.min(150, Math.round((current + delta) / 5) * 5));
            if (next > 0) {
                setIsMuted(false);
            }
            setVolume(next);
            showVolumeHud(next, next === 0);
        },
        [volume, isMuted, setVolume, showVolumeHud]
    );

    const toggleMute = useCallback(() => {
        if (isMuted) {
            setIsMuted(false);
            const restore = prevVolume || 80;
            setVolume(restore);
            showVolumeHud(restore, false);
        } else {
            setPrevVolume(volume || 80);
            setIsMuted(true);
            setVolume(0);
            showVolumeHud(0, true);
        }
    }, [isMuted, prevVolume, volume, setVolume, showVolumeHud]);

    // ─── Seek HUD (Continuous Cumulative Seconds + Debounced Dispatch) ───────
    const [seekHud, setSeekHud] = useState<SeekHudState | null>(null);
    const seekHudTimeoutRef = useRef<number | null>(null);
    const seekBaseTimeRef = useRef<number | null>(null);
    const pendingSeekDeltaRef = useRef<number>(0);
    const pendingSeekTimerRef = useRef<number | null>(null);
    const seekResumeRef = useRef<boolean>(false);

    const showSeekHud = useCallback((delta: number) => {
        const direction = delta > 0 ? 'forward' : 'backward';
        const step = Math.abs(delta);

        setSeekHud((prev) => {
            if (prev && prev.direction === direction) {
                return {
                    direction,
                    seconds: prev.seconds + step,
                };
            }
            return {
                direction,
                seconds: step,
            };
        });

        if (seekHudTimeoutRef.current) window.clearTimeout(seekHudTimeoutRef.current);
        seekHudTimeoutRef.current = window.setTimeout(() => {
            setSeekHud(null);
        }, 800);
    }, []);

    const skipWithHud = useCallback(
        (delta: number) => {
            const {
                currentTime: storeTime,
                duration: storeDuration,
                isPlaying: storeIsPlaying,
            } = usePlayerStore.getState();
            if (seekBaseTimeRef.current === null) {
                seekBaseTimeRef.current = storeTime;
                if (storeIsPlaying) {
                    seekResumeRef.current = true;
                    void delulu.player.pause().catch(console.error);
                } else {
                    seekResumeRef.current = false;
                }
            }
            pendingSeekDeltaRef.current += delta;

            const maxDuration = storeDuration > 0 ? storeDuration : Infinity;
            const previewTarget = Math.max(
                0,
                Math.min(seekBaseTimeRef.current + pendingSeekDeltaRef.current, maxDuration),
            );
            usePlayerStore.setState({
                currentTime: previewTarget,
                pendingSeekTarget: { target: previewTarget, expiresAt: Date.now() + 1000 },
            });
            showSeekHud(delta);

            if (pendingSeekTimerRef.current) window.clearTimeout(pendingSeekTimerRef.current);
            pendingSeekTimerRef.current = window.setTimeout(() => {
                const base = seekBaseTimeRef.current;
                const totalDelta = pendingSeekDeltaRef.current;
                const shouldResume = seekResumeRef.current;
                seekBaseTimeRef.current = null;
                pendingSeekDeltaRef.current = 0;
                pendingSeekTimerRef.current = null;
                seekResumeRef.current = false;

                if (base !== null && totalDelta !== 0) {
                    const dur = usePlayerStore.getState().duration;
                    const finalTarget = Math.max(
                        0,
                        Math.min(base + totalDelta, dur > 0 ? dur : Infinity),
                    );
                    void seek(finalTarget, true).finally(() => {
                        if (shouldResume && usePlayerStore.getState().isOpen) {
                            void delulu.player.play().catch(console.error);
                        }
                    });
                } else if (shouldResume && usePlayerStore.getState().isOpen) {
                    void delulu.player.play().catch(console.error);
                }
            }, 220);
        },
        [seek, showSeekHud]
    );

    // ─── Keyboard Shortcuts (Frame Matching Engine) ────────────────────────
    const lastKeySeekRef = useRef<number>(0);
    const lastKeyVolRef = useRef<number>(0);
    const lastWheelSeekRef = useRef<number>(0);
    const lastWheelVolRef = useRef<number>(0);
    const lastWheelZoomRef = useRef<number>(0);
    const playerContainerRef = useRef<HTMLDivElement | null>(null);

    const toggleFullscreen = useCallback(async () => {
        try {
            const isFs = await delulu.window.toggleFullscreen();
            setIsFullscreen(isFs);
        } catch {
            try {
                const appWindow = getCurrentWindow();
                const current = await appWindow.isFullscreen();
                await appWindow.setFullscreen(!current);
                setIsFullscreen(!current);
            } catch (err) {
                console.warn('[PlayerOverlay] Fullscreen toggle failed:', err);
            }
        }
    }, []);

    useEffect(() => {
        if (!isOpen) return;

        const handleKeyDown = (e: KeyboardEvent) => {
            // Ignore if active on input
            if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) return;

            // 1. Play / Pause (Space or K)
            if (e.code === 'Space' || e.code === 'KeyK' || e.key === 'k' || e.key === 'K') {
                e.preventDefault();
                resetActivity();
                togglePlayPause();
                return;
            }

            // 2. Fullscreen (F or F11)
            if (e.code === 'KeyF' || e.key === 'f' || e.key === 'F' || e.code === 'F11' || e.key === 'F11') {
                e.preventDefault();
                toggleFullscreen();
                return;
            }

            // 3. ArrowLeft / ArrowRight Seek
            if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
                e.preventDefault();
                const now = performance.now();
                if (now - lastKeySeekRef.current < 70) return;
                lastKeySeekRef.current = now;
                const seconds = Number.parseInt(e.shiftKey ? shiftSeekTime : seekTime, 10) || 10;
                const delta = e.code === 'ArrowLeft' ? -seconds : seconds;
                skipWithHud(delta);
                return;
            }

            // 4. J / L Seek (-10s / +10s)
            if (e.code === 'KeyJ' || e.key === 'j' || e.key === 'J') {
                e.preventDefault();
                const now = performance.now();
                if (now - lastKeySeekRef.current < 70) return;
                lastKeySeekRef.current = now;
                skipWithHud(-10);
                return;
            }
            if (e.code === 'KeyL' || e.key === 'l' || e.key === 'L') {
                e.preventDefault();
                const now = performance.now();
                if (now - lastKeySeekRef.current < 70) return;
                lastKeySeekRef.current = now;
                skipWithHud(10);
                return;
            }

            // 5. Volume: Up / Down Arrow (+5 / -5 with boost up to 150%)
            if (e.code === 'ArrowUp' || e.code === 'ArrowDown') {
                e.preventDefault();
                const now = performance.now();
                if (now - lastKeyVolRef.current < 50) return;
                lastKeyVolRef.current = now;
                adjustVolume(e.code === 'ArrowUp' ? 5 : -5);
                return;
            }

            // 6. Mute: M
            if (e.code === 'KeyM' || e.key === 'm' || e.key === 'M') {
                e.preventDefault();
                toggleMute();
                return;
            }

            // 7. Numbers 0-9: Seek to percentage (0% to 90%)
            if (!e.ctrlKey && !e.metaKey && !e.altKey && /^[0-9]$/.test(e.key)) {
                e.preventDefault();
                const num = parseInt(e.key, 10);
                if (duration > 0) {
                    const target = (num / 10) * duration;
                    const delta = target - usePlayerStore.getState().currentTime;
                    seek(target, true);
                    showSeekHud(delta >= 0 ? Math.max(1, Math.round(delta)) : Math.min(-1, Math.round(delta)));
                }
                return;
            }

            // 8. Screenshot: S
            if (!e.ctrlKey && !e.metaKey && !e.altKey && (e.code === 'KeyS' || e.key === 's' || e.key === 'S')) {
                e.preventDefault();
                delulu.player
                    .screenshot(null, true)
                    .then(() => showToast('Screenshot saved'))
                    .catch((err) => console.error('[PlayerOverlay] screenshot failed:', err));
                return;
            }

            // 9. Escape: close context menu, exit fullscreen, or close player
            if (e.code === 'Escape' || e.key === 'Escape') {
                e.preventDefault();
                if (contextMenuPosRef.current) {
                    handleCloseContextMenu();
                    return;
                }
                delulu.window
                    .isFullscreen()
                    .then((isFs) => {
                        if (isFs) {
                            delulu.window.toggleFullscreen().catch(() => {});
                        } else {
                            closePlayer();
                        }
                    })
                    .catch(() => {
                        try {
                            const appWindow = getCurrentWindow();
                            appWindow.isFullscreen().then((isFs) => {
                                if (isFs) {
                                    appWindow.setFullscreen(false).catch(() => {});
                                    setIsFullscreen(false);
                                } else {
                                    closePlayer();
                                }
                            }).catch(() => closePlayer());
                        } catch {
                            closePlayer();
                        }
                    });
                return;
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [
        isOpen,
        duration,
        togglePlayPause,
        toggleFullscreen,
        skipWithHud,
        adjustVolume,
        toggleMute,
        seek,
        seekTime,
        shiftSeekTime,
        showSeekHud,
        closePlayer,
        resetActivity,
        handleCloseContextMenu,
        showToast,
    ]);

    // ─── Mouse Wheel Scroll Controls (Volume & Shift+Wheel Seek) ───────────
    useEffect(() => {
        const el = playerContainerRef.current;
        if (!el || !isOpen) return;

        const onWheelNative = (e: WheelEvent) => {
            const target = e.target as HTMLElement | null;
            if (
                target &&
                target.closest(
                    '.source-picker-modal, .player-stream-modal, .frame-subtitle-panel, .frame-audio-panel, .audio-device-panel, .frame-audio-tracks-panel, .network-stats-panel, .network-stats-modal, .player-drawer-panel, .player-drawer-body, .player-drawer-tab, .frame-context-menu, .frame-context-submenu, input, textarea'
                )
            ) {
                return;
            }

            e.preventDefault();

            // 1. Shift + Mouse Scroll = Video Seek
            if (e.shiftKey) {
                const rawDelta = Math.abs(e.deltaY) >= 2 ? e.deltaY : e.deltaX;
                if (Math.abs(rawDelta) < 2) return;

                const now = performance.now();
                if (now - lastWheelSeekRef.current < 65) return;
                lastWheelSeekRef.current = now;

                const delta = rawDelta < 0 ? 10 : -10;
                skipWithHud(delta);
                return;
            }

            // 2. Ctrl + Mouse Scroll = Player Zoom (mpv video-zoom, 0.1 per step, 1.0x - 4.0x)
            if (e.ctrlKey) {
                const now = performance.now();
                if (now - lastWheelZoomRef.current < 65) return;
                lastWheelZoomRef.current = now;

                const zoom = Math.max(0, Math.min(3, usePlayerStore.getState().zoom + (e.deltaY < 0 ? 0.1 : -0.1)));
                setPlayerZoom(zoom);
                showZoomHud(zoom);
                return;
            }

            // 3. Normal Mouse Scroll = Volume Adjustment (with 150% boost)
            if (Math.abs(e.deltaY) < 2) return;
            const now = performance.now();
            if (now - lastWheelVolRef.current < 35) return;
            lastWheelVolRef.current = now;

            const step = e.deltaY < 0 ? 5 : -5;
            adjustVolume(step);
        };

        el.addEventListener('wheel', onWheelNative, { passive: false });
        return () => el.removeEventListener('wheel', onWheelNative);
    }, [isOpen, skipWithHud, adjustVolume, setPlayerZoom, showZoomHud]);

    // Cleanup HUD timers
    useEffect(() => {
        return () => {
            if (volumeHudTimeoutRef.current) window.clearTimeout(volumeHudTimeoutRef.current);
            if (seekHudTimeoutRef.current) window.clearTimeout(seekHudTimeoutRef.current);
            if (pendingSeekTimerRef.current) window.clearTimeout(pendingSeekTimerRef.current);
            if (zoomHudTimeoutRef.current) window.clearTimeout(zoomHudTimeoutRef.current);
        };
    }, []);

    const contextMenuControls = useMemo(
        () => ({
            togglePlay: togglePlayPause,
            setSpeed: async (nextSpeed: number) => {
                await delulu.player.setSpeed(nextSpeed);
                setSpeed(nextSpeed);
            },
            toggleAudioNormalization: async () => {
                const active = await delulu.player.toggleAudioNormalization();
                setIsNormalizingAudio(active);
                return active;
            },
            toggleMute,
            setAspectRatio: async (ratio: string) => {
                await delulu.player.setAspectRatio(ratio);
                setAspectRatio(ratio);
            },
            setVideoRotate: async (degrees: number) => {
                await delulu.player.setVideoRotate(degrees);
                setRotate(degrees);
            },
            toggleCurvedDisplay: handleToggleCurved,
            setDeinterlace: async (enable: boolean) => {
                await delulu.player.setDeinterlace(enable);
                setDeinterlace(enable);
            },
            takeScreenshot: (includeSubtitles = true) =>
                delulu.player.screenshot(null, includeSubtitles),
        }),
        [togglePlayPause, toggleMute, handleToggleCurved]
    );

    const nextEpisodeDecision = useMemo(
        () =>
            evaluateNextEpisodeDecision({
                mediaType,
                isTrailer,
                hasNextAiredEpisode: nextEpisode !== null,
                currentTimeSec: currentTime,
                durationSec: duration,
                isEnded,
                skipData,
                autoplayNextEpisode,
                nextEpisodeToast,
                dismissed: isNextEpisodeDismissed,
            }),
        [
            mediaType,
            isTrailer,
            nextEpisode,
            currentTime,
            duration,
            isEnded,
            skipData,
            autoplayNextEpisode,
            nextEpisodeToast,
            isNextEpisodeDismissed,
        ]
    );

    const activeSkipPill = useMemo(() => {
        if (!isVideoReady || isTrailer || isEnded) return null;
        const rawPill = resolveActiveSkipPill(skipData, currentTime, duration, {
            suppressOutroForNextEpisode: nextEpisodeDecision.visible,
        });
        if (!rawPill || dismissedSkipKeys.includes(rawPill.key)) return null;
        return rawPill;
    }, [
        isVideoReady,
        isTrailer,
        isEnded,
        skipData,
        currentTime,
        duration,
        nextEpisodeDecision.visible,
        dismissedSkipKeys,
    ]);

    useEffect(() => {
        if (
            !nextEpisode ||
            !shouldPrefetchNextEpisode({
                enabled: prefetchNextEpisode,
                mediaType,
                isTrailer,
                isVideoReady,
                hasNextAiredEpisode: nextEpisode !== null,
                currentTimeSec: currentTime,
                durationSec: duration,
                skipData,
            })
        ) {
            return;
        }
        prefetchNextEpisodeStreams(tmdbId, nextEpisode, (m, id, s, e) =>
            delulu.core.playback.resolveStreams(m, id, s, e)
        );
    }, [
        prefetchNextEpisode,
        mediaType,
        tmdbId,
        isTrailer,
        isVideoReady,
        nextEpisode,
        currentTime,
        duration,
        skipData,
    ]);

    const handleSkipSegment = useCallback(
        (pill: ActiveSkipPill) => {
            dismissSkipSegment(pill.key);
            const clampedTarget =
                duration > 1
                    ? Math.min(pill.seekTargetSec, Math.max(0, duration - 1))
                    : pill.seekTargetSec;
            void seek(clampedTarget, true);
            resetActivity();
        },
        [dismissSkipSegment, duration, seek, resetActivity]
    );

    const controlsVisible = isUserActive && !contextMenuPos;

    if (!isOpen) return null;

    return (
        <div
            ref={playerContainerRef}
            className={`player-overlay-container ${isTransitionedReady ? 'video-ready' : ''} ${
                !isUserActive && !contextMenuPos ? 'user-inactive' : ''
            } ${isFullscreen ? 'is-fullscreen' : ''}`}
            onContextMenu={(e) => {
                const target = e.target as HTMLElement | null;
                if (target && ['INPUT', 'TEXTAREA'].includes(target.tagName)) return;
                e.preventDefault();
                e.stopPropagation();
                setContextMenuPos({ x: e.clientX, y: e.clientY });
                resetActivity();
            }}
        >
            {/* Full Movie/Show Backdrop Guard with smooth 250ms delayed transition */}
            <div className={`player-backdrop-guard ${isTransitionedReady ? 'fade-out' : ''}`}>
                {backdropPath && (
                    <div
                        className="player-backdrop-img"
                        style={{
                            backgroundImage: `url(${formatImageUrl(backdropPath)})`,
                        }}
                    />
                )}
            </div>

            {/* Glassmorphic Volume HUD (Center overlay with 150% Sound Boost) */}
            <PlayerVolumeHud volumeHud={volumeHud} />
            {/* Fallback Notification Pill */}
            {fallbackNotification && (
                <div className="player-fallback-pill">
                    <span>{fallbackNotification}</span>
                </div>
            )}
            {/* Right-edge drawer tab */}
            {!isTrailer && <PlayerDrawer />}
            {/* Sliding Seek HUD Badge (Shift+Scroll, Arrows, J/L, Numbers) */}
            <PlayerSeekHud seekHud={seekHud} />
            {/* Zoom HUD (Ctrl+Scroll) */}
            <PlayerZoomHud zoom={zoomHud} />

            {/* Top Navigation Bar: Non-auto-hide, hidden strictly on fullscreen */}
            <DefaultNav isPlayerMode={true} isFullscreen={isFullscreen} />

            {/* Top Controls Header: Back Button + Title + Stream Metadata Badges (auto-hides on idle) */}
            <div
                className="player-controls-header"
                onClick={(e) => e.stopPropagation()}
            >
                <button
                    type="button"
                    className="player-back-btn"
                    onClick={(e) => {
                        e.currentTarget.blur();
                        closePlayer();
                    }}
                    title="Go back (Esc)"
                    aria-label="Back"
                >
                    <ChevronLeft size={29} strokeWidth={2.2} />
                </button>

                {displayTitle && (
                    <div
                        ref={titleContainerRef}
                        className={`player-header-title-wrap ${
                            isTitleOverflowing ? 'is-overflowing' : ''
                        }`}
                        onMouseEnter={checkTitleOverflow}
                        style={
                            isTitleOverflowing && titleOverflowDist > 0
                                ? ({
                                      '--marquee-dist': `${titleOverflowDist + 16}px`,
                                      '--marquee-dur': `${titleMarqueeDuration}s`,
                                  } as React.CSSProperties)
                                : undefined
                        }
                    >
                        <span ref={titleTextRef} className="player-header-title-text">
                            {displayTitle}
                        </span>
                    </div>
                )}

                {streamBadges.length > 0 && (
                    <div className="player-stream-badges">
                        {streamBadges.map((badge, idx) => (
                            <span key={idx} className="player-stream-badge">
                                {badge}
                            </span>
                        ))}
                    </div>
                )}
            </div>

            {/* Center Area: Single click toggles play/pause, Double click toggles fullscreen */}
            <main
                className="player-center-click-area"
                onClick={() => {
                    const now = Date.now();
                    if (
                        contextMenuPosRef.current ||
                        now - lastContextMenuDismissTimeRef.current < 350
                    ) {
                        handleCloseContextMenu();
                        return;
                    }
                    if (activeModal !== null) {
                        setActiveModal(null);
                        return;
                    }
                    togglePlayPause();
                }}
                onDoubleClick={toggleFullscreen}
            >
                {(!isTransitionedReady || showBuffering) && (
                    <LogoLoader
                        logoUrl={logoUrl}
                        title={displayTitle || mediaTitle}
                        isReady={isVideoReady && !showBuffering}
                    />
                )}
            </main>

            <SkipSegmentPill
                pill={isDrawerOpen || isSourcePickerOpen ? null : activeSkipPill}
                controlsVisible={controlsVisible}
                onSkip={handleSkipSegment}
                onDismiss={dismissSkipSegment}
            />

            <NextEpisodeCard
                episode={nextEpisode}
                posterPath={posterPath}
                visible={
                    nextEpisodeDecision.visible &&
                    !isDrawerOpen &&
                    !isSourcePickerOpen &&
                    (isVideoReady || isEnded)
                }
                autoPlay={nextEpisodeDecision.autoPlay}
                isPaused={!isPlaying}
                isDrawerOpen={isDrawerOpen}
                controlsVisible={controlsVisible}
                onPlayNext={() => void playNextEpisode(nextEpisodeDecision.shouldMarkCurrentWatched)}
                onDismiss={dismissNextEpisode}
            />

            {/* Bottom Controls Bar (Frame Seekbar + Controls) */}
            <footer className="player-hud-bottom" onClick={(e) => e.stopPropagation()}>
                {/* Frame Progress Bar Component with Scrubber & Hover Tooltip */}
                <PlayerProgressBar
                    currentTime={currentTime}
                    duration={duration}
                    bufferedTime={bufferedTime}
                    chapters={streamMetadata?.chapters}
                    isPlaying={isPlaying}
                    onSeek={seek}
                    onActivity={resetActivity}
                    formatTime={formatTime}
                />

                {/* Control Bar */}
                <div className="frame-control-bar">
                    <div className="frame-controls-left">
                        {/* Play / Pause Button */}
                        <button
                            type="button"
                            className="frame-btn"
                            onClick={(e) => {
                                e.currentTarget.blur();
                                togglePlayPause();
                                resetActivity();
                            }}
                            title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
                            aria-label={isPlaying ? 'Pause' : 'Play'}
                        >
                            {isPlaying ? (
                                <Pause size={24} fill="currentColor" />
                            ) : (
                                <Play size={24} fill="currentColor" />
                            )}
                        </button>

                        {/* Rewind 10s */}
                        <button
                            type="button"
                            className="frame-btn"
                            onClick={(e) => {
                                e.currentTarget.blur();
                                skipWithHud(-10);
                            }}
                            title="Rewind 10s (Left Arrow / J)"
                            aria-label="Rewind 10s"
                        >
                            <RotateCcw size={22} />
                        </button>

                        {/* Forward 10s */}
                        <button
                            type="button"
                            className="frame-btn"
                            onClick={(e) => {
                                e.currentTarget.blur();
                                skipWithHud(10);
                            }}
                            title="Forward 10s (Right Arrow / L)"
                            aria-label="Forward 10s"
                        >
                            <RotateCw size={22} />
                        </button>

                        {/* Volume Control: Button + 150% Boost Slider */}
                        <div className="frame-volume">
                            <button
                                type="button"
                                className="frame-btn"
                                onClick={(e) => {
                                    e.currentTarget.blur();
                                    toggleMute();
                                }}
                                title={isMuted || volume === 0 ? 'Unmute (M)' : `Mute (M) - ${Math.round(volume)}%`}
                                aria-label="Mute"
                            >
                                {isMuted || volume === 0 ? (
                                    <VolumeX size={24} />
                                ) : (
                                    <Volume2 size={24} />
                                )}
                            </button>
                            <input
                                type="range"
                                min={0}
                                max={150}
                                value={isMuted ? 0 : volume}
                                onChange={(e) => {
                                    const next = Number(e.target.value);
                                    if (next > 0) setIsMuted(false);
                                    setVolume(next);
                                    showVolumeHud(next, next === 0);
                                    resetActivity();
                                }}
                                className={`frame-volume-slider ${volume > 100 ? 'is-boosted' : ''}`}
                                title={`Volume: ${isMuted ? 0 : Math.round(volume)}%${volume > 100 ? ' (Boost)' : ''}`}
                            />
                        </div>

                        {/* Timestamps */}
                        <span className="frame-time">
                            {formatTime(currentTime)} / {formatTime(duration)}
                        </span>
                    </div>

                    <div className="frame-controls-right">
                        {/* Stream / Network Speed Activity (torrent sources only) */}
                        {isTorrentStream && (
                            <button
                                type="button"
                                className={`frame-btn ${activeModal === 'stats' ? 'is-active' : ''}`}
                                onClick={(e) => {
                                    e.currentTarget.blur();
                                    setActiveModal((prev) => (prev === 'stats' ? null : 'stats'));
                                    resetActivity();
                                }}
                                title="Network Speed / Stream Activity"
                                aria-label="Network Speed"
                            >
                                <Activity size={22} />
                            </button>
                        )}

                        {/* Audio Output Devices Button */}
                        <button
                            type="button"
                            className={`frame-btn ${activeModal === 'audio' ? 'is-active' : ''}`}
                            onClick={(e) => {
                                e.currentTarget.blur();
                                setActiveModal((prev) => (prev === 'audio' ? null : 'audio'));
                                resetActivity();
                            }}
                            title="Audio Output Device"
                            aria-label="Audio Output Device"
                        >
                            <Headphones size={22} />
                        </button>

                        {/* Audio Tracks (Languages) Button */}
                        {audioTracks.length > 0 && (
                            <button
                                type="button"
                                className={`frame-btn ${activeModal === 'audioTracks' ? 'is-active' : ''}`}
                                onClick={(e) => {
                                    e.currentTarget.blur();
                                    setActiveModal((prev) => (prev === 'audioTracks' ? null : 'audioTracks'));
                                    resetActivity();
                                }}
                                title="Audio Tracks"
                                aria-label="Audio Tracks"
                            >
                                <AudioLines size={22} />
                            </button>
                        )}

                        {/* Video Quality Button (HLS multi-variant streams) */}
                        {canShowVideoQuality && (
                            <button
                                type="button"
                                className={`frame-btn ${activeModal === 'quality' ? 'is-active' : ''}`}
                                onClick={(e) => {
                                    e.currentTarget.blur();
                                    setActiveModal((prev) => (prev === 'quality' ? null : 'quality'));
                                    resetActivity();
                                }}
                                title="Quality"
                                aria-label="Quality"
                            >
                                <SlidersHorizontal size={20} />
                            </button>
                        )}

                        {/* Subtitles Button */}
                        {canShowSubtitles && (
                            <button
                                type="button"
                                className={`frame-btn ${activeModal === 'subtitles' ? 'is-active' : ''}`}
                                onClick={(e) => {
                                    e.currentTarget.blur();
                                    setActiveModal((prev) => (prev === 'subtitles' ? null : 'subtitles'));
                                    resetActivity();
                                }}
                                title="Subtitles"
                                aria-label="Subtitles"
                            >
                                <Subtitles size={22} />
                            </button>
                        )}

                        {/* Virtual Curved Display Toggle */}
                        <VirtualCurveButton
                            active={isCurvedDisplay}
                            onClick={handleToggleCurved}
                        />

                        {/* Fullscreen Button */}
                        <button
                            type="button"
                            className="frame-btn"
                            onClick={(e) => {
                                e.currentTarget.blur();
                                setActiveModal(null);
                                toggleFullscreen();
                                resetActivity();
                            }}
                            title={isFullscreen ? 'Exit Fullscreen (F)' : 'Fullscreen (F)'}
                            aria-label="Fullscreen"
                        >
                            {isFullscreen ? <Minimize size={24} /> : <Maximize size={24} />}
                        </button>
                    </div>
                </div>
            </footer>

            {/* Smoothly Transitioning Overlays (Audio Output Device, Subtitles & Stream Telemetry) */}
            <AnimatePresence mode="wait">
                {activeModal === 'audio' && (
                    <AudioDeviceModal
                        key="audio-device-modal"
                        onClose={() => setActiveModal(null)}
                    />
                )}
                {activeModal === 'audioTracks' && (
                    <AudioTracksModal
                        key="audio-tracks-modal"
                        onClose={() => setActiveModal(null)}
                    />
                )}
                {activeModal === 'quality' && canShowVideoQuality && (
                    <VideoQualityModal
                        key="video-quality-modal"
                        onClose={() => setActiveModal(null)}
                    />
                )}
                {activeModal === 'subtitles' && canShowSubtitles && (
                    <SubtitleModal
                        key="subtitle-modal"
                        onClose={() => setActiveModal(null)}
                    />
                )}
                {activeModal === 'stats' && torrentInfoHash && (
                    <NetworkStatsModal
                        key="network-stats-modal"
                        infoHash={torrentInfoHash}
                        onClose={() => setActiveModal(null)}
                    />
                )}
            </AnimatePresence>

            {/* Frame-identical Player Context Menu (App Theme Surface) */}
            {contextMenuPos && (
                <PlayerContextMenu
                    x={contextMenuPos.x}
                    y={contextMenuPos.y}
                    onClose={handleCloseContextMenu}
                    state={{
                        paused: !isPlaying,
                        speed,
                        muted: isMuted || volume === 0,
                        aspectRatio,
                        rotate,
                        deinterlace,
                    }}
                    controls={contextMenuControls}
                    shader={{
                        enabled: isCurvedDisplay,
                        isNormalizingAudio,
                    }}
                    isFullscreen={isFullscreen}
                    toggleFullscreen={toggleFullscreen}
                    resetZoom={resetZoom}
                    setZoomScale={setZoomScale}
                    currentZoomScale={Math.pow(2, zoom)}
                    showToast={showToast}
                />
            )}
        </div>
    );
};
