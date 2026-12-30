// ============================================================================
// Delulu Desktop - LogoLoaderStatus Component
// Typography-only status display beneath the liquid logo loader
// ============================================================================

import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { usePlayerStore } from '../../store/usePlayerStore';
import { useStreamStore } from '../../store/useStreamStore';

const FUN_WORDS = [
    'Flibbertigibbeting',
    'Discombobulating',
    'Fathoming',
    'Vibing',
    'Hatching',
    'Germinating',
    'Wandering',
    'Manifesting',
    'Enchanting',
    'Ideating',
    'Spinning',
];

interface LogoLoaderStatusProps {
    isReady?: boolean;
}

export const LogoLoaderStatus: React.FC<LogoLoaderStatusProps> = ({ isReady }) => {
    const isResolvingStreams = useStreamStore((s) => s.isResolvingStreams);
    const currentStream = useStreamStore((s) => s.currentStream);
    const resolutionError = useStreamStore((s) => s.resolutionError);
    const hasAvailableStreams = useStreamStore((s) => s.availableStreams.length > 0);
    const isAutoFallingBack = useStreamStore((s) => s.isAutoFallingBack);
    const fallbackNotification = useStreamStore((s) => s.fallbackNotification);
    const isBuffering = usePlayerStore((s) => s.isBuffering);
    const isVideoReady = usePlayerStore((s) => s.isVideoReady);
    const isTrailer = usePlayerStore((s) => s.isTrailer);

    const [wordIndex, setWordIndex] = useState(0);

    // Whimsical word cycling while querying addons
    useEffect(() => {
        if (!isResolvingStreams) return;
        const timer = window.setInterval(() => {
            setWordIndex((prev) => (prev + 1) % FUN_WORDS.length);
        }, 1400);
        return () => window.clearInterval(timer);
    }, [isResolvingStreams]);

    // Determine current status message
    let statusText = '';
    if (isTrailer) {
        if (isBuffering && isVideoReady) {
            statusText = 'Buffering...';
        }
    } else if (isResolvingStreams) {
        statusText = `${FUN_WORDS[wordIndex]}...`;
    } else if (fallbackNotification) {
        statusText = fallbackNotification;
    } else if (isAutoFallingBack) {
        statusText = 'Switching to alternative source...';
    } else if (resolutionError && !currentStream) {
        statusText = resolutionError;
    } else if (!isVideoReady && currentStream) {
        statusText = 'Connecting to stream...';
    } else if (isBuffering && isVideoReady) {
        statusText = 'Buffering...';
    } else if (!isVideoReady && hasAvailableStreams) {
        statusText = 'Select a source';
    }

    if (!statusText || (isReady && !isBuffering)) return null;

    return (
        <div className="logo-loader-status" aria-live="polite">
            <AnimatePresence mode="wait">
                <motion.span
                    key={statusText}
                    initial={{ opacity: 0, y: 3 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -3 }}
                    transition={{ duration: 0.22, ease: 'easeOut' }}
                    className="logo-loader-status-text"
                >
                    {statusText}
                </motion.span>
            </AnimatePresence>
        </div>
    );
};
