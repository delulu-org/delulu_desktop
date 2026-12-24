// ============================================================================
// Delulu Desktop - Subtitle Modal Component
// Multi-column subtitle manager matching Frame architecture & Audio Device surface
// Stremio-aligned language normalization, priority sorting & off/on switching
// ============================================================================

import React, { useEffect, useMemo, useState, useRef } from 'react';
import { X, Minus, Plus } from 'lucide-react';
import { motion } from 'framer-motion';
import { usePlayerStore } from '../../store/usePlayerStore';
import { normalizeLanguage, LANGUAGE_PRIORITIES } from '../../utils/languages';
import type { SubtitleItem } from '@delulu/shell';
import './SubtitleModal.css';

interface SubtitleModalProps {
    isOpen?: boolean;
    onClose: () => void;
}

export const SubtitleModal: React.FC<SubtitleModalProps> = ({ isOpen = true, onClose }) => {
    const subtitles = usePlayerStore((s) => s.subtitles);
    const isResolvingSubtitles = usePlayerStore((s) => s.isResolvingSubtitles);
    const mediaType = usePlayerStore((s) => s.mediaType);
    const tmdbId = usePlayerStore((s) => s.tmdbId);
    const seasonNumber = usePlayerStore((s) => s.seasonNumber);
    const episodeNumber = usePlayerStore((s) => s.episodeNumber);
    const fetchSubtitles = usePlayerStore((s) => s.fetchSubtitles);

    const activeSubtitleId = usePlayerStore((s) => s.activeSubtitleId);
    const setActiveSubtitleId = usePlayerStore((s) => s.setActiveSubtitleId);
    const subDelay = usePlayerStore((s) => s.subDelay);
    const setSubDelay = usePlayerStore((s) => s.setSubDelay);
    const subScale = usePlayerStore((s) => s.subScale);
    const setSubScale = usePlayerStore((s) => s.setSubScale);
    const subPosition = usePlayerStore((s) => s.subPosition);
    const setSubPosition = usePlayerStore((s) => s.setSubPosition);

    const [userSelectedLang, setUserSelectedLang] = useState<string | null>(null);
    const activeLangRef = useRef<HTMLButtonElement | null>(null);
    const activeTrackRef = useRef<HTMLButtonElement | null>(null);

    // Auto-fetch if opened and external subtitles have not yet been fetched
    useEffect(() => {
        if (!isOpen || !tmdbId || isResolvingSubtitles) return;
        const hasExternal = subtitles.some((s) => s.source !== 'EMBEDDED');
        if (!hasExternal) {
            fetchSubtitles(mediaType, tmdbId, seasonNumber, episodeNumber).catch(console.warn);
        }
    }, [isOpen, subtitles, isResolvingSubtitles, mediaType, tmdbId, seasonNumber, episodeNumber, fetchSubtitles]);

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

    // Group subtitles by normalized canonical language (deduplicating embedded container tracks from MPV)
    const { languages, tracksByLang, activeLangCode } = useMemo(() => {
        const langMap = new Map<string, { code: string; name: string; tracks: SubtitleItem[] }>();
        const seenEmbeddedKeys = new Set<string>();

        subtitles.forEach((track) => {
            const norm = normalizeLanguage(track.lang_code, track.language);

            // Deduplicate embedded tracks emitted by MPV
            if (track.source === 'EMBEDDED' || track.url.startsWith('embedded:')) {
                const cleanTitle = (track.title || '').trim().toLowerCase();
                const trackKey = `${norm.code}:${cleanTitle}`;
                if (seenEmbeddedKeys.has(trackKey)) {
                    return;
                }
                seenEmbeddedKeys.add(trackKey);
            }

            const entry = langMap.get(norm.code);
            if (entry) {
                entry.tracks.push(track);
            } else {
                langMap.set(norm.code, {
                    code: norm.code,
                    name: norm.name,
                    tracks: [track],
                });
            }
        });

        // Priority sort (English first, then alphabetical localeCompare, matching Stremio)
        const sortedLanguages = Array.from(langMap.values()).sort((a, b) => {
            const prioA = LANGUAGE_PRIORITIES[a.code] ?? 0;
            const prioB = LANGUAGE_PRIORITIES[b.code] ?? 0;
            if (prioA !== prioB) return prioB - prioA;
            return a.name.localeCompare(b.name);
        });

        let activeCode: string | null = null;
        if (activeSubtitleId) {
            for (const [code, entry] of langMap.entries()) {
                if (entry.tracks.some((t) => t.id === activeSubtitleId)) {
                    activeCode = code;
                    break;
                }
            }
        }

        return {
            languages: sortedLanguages,
            tracksByLang: langMap,
            activeLangCode: activeCode,
        };
    }, [subtitles, activeSubtitleId]);

    // Compute effective selected language (user override or active subtitle's language)
    const selectedLang = userSelectedLang ?? activeLangCode;

    // Current variants for selected language
    const currentVariants = useMemo(() => {
        if (!selectedLang || !activeSubtitleId) return [];
        return tracksByLang.get(selectedLang)?.tracks || [];
    }, [selectedLang, activeSubtitleId, tracksByLang]);

    // Viewport memory: scroll selected subtitle and language into view
    useEffect(() => {
        if (!isOpen) return;
        const timer = setTimeout(() => {
            activeLangRef.current?.scrollIntoView({ block: 'center', inline: 'nearest' });
            activeTrackRef.current?.scrollIntoView({ block: 'center', inline: 'nearest' });
        }, 50);
        return () => clearTimeout(timer);
    }, [isOpen, selectedLang, activeSubtitleId, languages.length, currentVariants.length]);

    // Reset user override when subtitles are turned off
    useEffect(() => {
        if (!isOpen) return;
        if (!activeSubtitleId) {
            setUserSelectedLang(null);
        }
    }, [isOpen, activeSubtitleId]);

    const handleTurnOff = () => {
        usePlayerStore.setState({ userHasTurnedOffSubtitles: true });
        setActiveSubtitleId(null);
        setUserSelectedLang(null);
    };

    const handleSelectLanguage = (langCode: string) => {
        setUserSelectedLang(langCode);
        const variants = tracksByLang.get(langCode)?.tracks || [];
        const isCurrentActiveInLang = variants.some((v) => v.id === activeSubtitleId);
        if (!isCurrentActiveInLang && variants.length > 0) {
            // Auto-select first variant like Stremio
            usePlayerStore.setState({ userHasTurnedOffSubtitles: false });
            setActiveSubtitleId(variants[0].id);
        }
    };

    const handleSelectTrack = (track: SubtitleItem) => {
        if (activeSubtitleId === track.id) {
            // Unselect -> turn off! (User: "subtitle select unselect")
            usePlayerStore.setState({ userHasTurnedOffSubtitles: true });
            setActiveSubtitleId(null);
            setUserSelectedLang(null);
        } else {
            usePlayerStore.setState({ userHasTurnedOffSubtitles: false });
            setActiveSubtitleId(track.id);
        }
    };

    if (!isOpen) return null;

    return (
        <motion.div
            className="frame-subtitle-panel"
            onClick={(e) => e.stopPropagation()}
            onWheel={(e) => e.stopPropagation()}
            initial={{ opacity: 0, y: 8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
        >
            <button
                type="button"
                className="frame-subtitle-close"
                onClick={onClose}
                title="Close"
                aria-label="Close"
            >
                <X size={22} />
            </button>

            <div className="frame-subtitle-grid">
                {/* Column 1: Subtitle Languages */}
                <div className="frame-subtitle-column frame-sub-col-langs">
                    <h4 className="frame-subtitle-col-title">Subtitles Languages</h4>
                    <div className="frame-subtitle-scroll">
                        <button
                            type="button"
                            className={`frame-subtitle-btn ${!activeSubtitleId ? 'is-active is-selected' : ''}`}
                            onClick={handleTurnOff}
                        >
                            <span className="frame-subtitle-name">OFF</span>
                            {!activeSubtitleId && <span className="frame-subtitle-dot" />}
                        </button>

                        {languages.map((lang) => {
                            const isSelected = selectedLang === lang.code;
                            const hasActive = activeLangCode === lang.code;

                            return (
                                <button
                                    key={lang.code}
                                    ref={isSelected || (!selectedLang && hasActive) ? activeLangRef : undefined}
                                    type="button"
                                    className={`frame-subtitle-btn ${isSelected ? 'is-selected' : ''} ${hasActive ? 'is-active' : ''}`}
                                    onClick={() => handleSelectLanguage(lang.code)}
                                >
                                    <span className="frame-subtitle-name" title={lang.name}>
                                        {lang.name}
                                    </span>
                                    {hasActive && <span className="frame-subtitle-dot" />}
                                </button>
                            );
                        })}

                        {languages.length === 0 && (
                            <div className="frame-subtitle-empty">
                                {isResolvingSubtitles ? 'Resolving...' : 'No subtitles found'}
                            </div>
                        )}
                    </div>
                </div>

                {/* Column 2: Subtitle Variants */}
                <div className="frame-subtitle-column frame-sub-col-variants">
                    <h4 className="frame-subtitle-col-title">Subtitles Variants</h4>
                    <div className="frame-subtitle-scroll">
                        {!activeSubtitleId ? (
                            <div className="frame-subtitle-empty">
                                Subtitles are disabled
                            </div>
                        ) : !selectedLang || currentVariants.length === 0 ? (
                            <div className="frame-subtitle-empty">
                                No variants available
                            </div>
                        ) : (
                            currentVariants.map((track, index) => {
                                const isActive = activeSubtitleId === track.id;
                                const formatBadge = (track.format || 'SRT').toUpperCase();
                                const sourceBadge = track.source ? track.source.toUpperCase() : null;
                                const trackTitle = track.title || `${selectedLang.toUpperCase()} #${index + 1}`;

                                return (
                                    <button
                                        key={track.id}
                                        ref={isActive ? activeTrackRef : undefined}
                                        type="button"
                                        className={`frame-subtitle-btn ${isActive ? 'is-active' : ''}`}
                                        onClick={() => handleSelectTrack(track)}
                                    >
                                        <div className="frame-subtitle-meta">
                                            <span className="frame-subtitle-name" title={trackTitle}>
                                                {trackTitle}
                                            </span>
                                            <div className="frame-subtitle-specs">
                                                <span>{formatBadge}</span>
                                                {sourceBadge && (
                                                    <>
                                                        <span className="frame-subtitle-sep">•</span>
                                                        <span>{sourceBadge}</span>
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                        {isActive && <span className="frame-subtitle-dot" />}
                                    </button>
                                );
                            })
                        )}
                    </div>
                </div>

                {/* Column 3: Subtitle Settings */}
                <div className={`frame-subtitle-column frame-sub-col-settings ${!activeSubtitleId ? 'is-disabled' : ''}`}>
                    <h4 className="frame-subtitle-col-title">Subtitles Settings</h4>
                    <div className="frame-subtitle-scroll">
                        {/* Delay */}
                        <div className="frame-subtitle-setting">
                            <label>Delay</label>
                            <div className="frame-stepper">
                                <button
                                    type="button"
                                    title="Earlier (-0.25s) — use if subtitles appear after audio"
                                    onClick={() => setSubDelay(Math.max(-10, Number((subDelay - 0.25).toFixed(2))))}
                                >
                                    <Minus size={17} />
                                </button>
                                <span
                                    className="frame-stepper-val"
                                    title="Double-click to reset (0.00s)"
                                    onDoubleClick={() => setSubDelay(0)}
                                >
                                    {subDelay === 0 ? '--' : `${subDelay > 0 ? '+' : ''}${subDelay.toFixed(2)}s`}
                                </span>
                                <button
                                    type="button"
                                    title="Later (+0.25s) — use if subtitles appear before audio"
                                    onClick={() => setSubDelay(Math.min(10, Number((subDelay + 0.25).toFixed(2))))}
                                >
                                    <Plus size={17} />
                                </button>
                            </div>
                        </div>

                        {/* Size */}
                        <div className="frame-subtitle-setting">
                            <label>Size</label>
                            <div className="frame-stepper">
                                <button
                                    type="button"
                                    title="Decrease size -10%"
                                    onClick={() => setSubScale(Math.max(0.5, Number((subScale - 0.1).toFixed(2))))}
                                >
                                    <Minus size={17} />
                                </button>
                                <span
                                    className="frame-stepper-val"
                                    title="Double-click to reset (100%)"
                                    onDoubleClick={() => setSubScale(1.0)}
                                >
                                    {Math.round(subScale * 100)}%
                                </span>
                                <button
                                    type="button"
                                    title="Increase size +10%"
                                    onClick={() => setSubScale(Math.min(2.5, Number((subScale + 0.1).toFixed(2))))}
                                >
                                    <Plus size={17} />
                                </button>
                            </div>
                        </div>

                        {/* Vertical Position */}
                        <div className="frame-subtitle-setting">
                            <label>Vertical Position</label>
                            <div className="frame-stepper">
                                <button
                                    type="button"
                                    title="Move down -5px"
                                    onClick={() => setSubPosition(Math.max(0, subPosition - 5))}
                                >
                                    <Minus size={17} />
                                </button>
                                <span
                                    className="frame-stepper-val"
                                    title="Double-click to reset (78px)"
                                    onDoubleClick={() => setSubPosition(78)}
                                >
                                    {subPosition}px
                                </span>
                                <button
                                    type="button"
                                    title="Move up +5px"
                                    onClick={() => setSubPosition(Math.min(200, subPosition + 5))}
                                >
                                    <Plus size={17} />
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </motion.div>
    );
};
