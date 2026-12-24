// ============================================================================
// Delulu Desktop - Source Picker Modal Component
// ============================================================================

import React, { useEffect, useState } from 'react';
import { X, AlertCircle } from 'lucide-react';
import { usePlayerStore } from '../../store/usePlayerStore';
import { useStreamStore } from '../../store/useStreamStore';
import type { StreamItem as ShellStreamItem } from '@delulu/shell';
import { StreamItem } from './StreamItem';
import { DrawerDropdown } from './DrawerDropdown';
import { StreamFilterMenu } from './StreamFilterMenu';
import { useStreamFilterState } from './useStreamFilters';
import { getStreamKey } from '../../utils/streamSelector';
import './SourcePickerModal.css';

const FUN_WORDS = [
    'Flibbertigibbeting',
    'Discombobulating',
    'Vibing',
    'Hatching',
    'Germinating',
    'Wandering',
    'Manifesting',
    'Enchanting',
    'Ideating',
    'Spinning',
];

export const SourcePickerModal: React.FC = () => {
    const isSourcePickerOpen = useStreamStore((s) => s.isSourcePickerOpen);
    const isResolving = useStreamStore((s) => s.isResolvingStreams);
    const rankedStreams = useStreamStore((s) => s.rankedStreams);
    const availableStreams = useStreamStore((s) => s.availableStreams);
    const resolutionError = useStreamStore((s) => s.resolutionError);
    const closePicker = useStreamStore((s) => s.closeSourcePicker);
    const openStream = usePlayerStore((s) => s.openStream);
    const mediaTitle = usePlayerStore((s) => s.mediaTitle);
    const mediaType = usePlayerStore((s) => s.mediaType);
    const seasonNumber = usePlayerStore((s) => s.seasonNumber);
    const episodeNumber = usePlayerStore((s) => s.episodeNumber);
    const failedStreamKeys = useStreamStore((s) => s.failedStreamKeys);

    const [wordIndex, setWordIndex] = useState(0);
    const {
        allItems,
        addonOptions,
        selectedAddon,
        setSelectedAddon,
        streamFilters,
        setStreamFilters,
        filteredItems,
        resetFilters,
    } = useStreamFilterState(rankedStreams, availableStreams, isResolving);

    useEffect(() => {
        if (!isSourcePickerOpen) resetFilters();
    }, [isSourcePickerOpen, resetFilters]);

    useEffect(() => {
        if (!isResolving) return;
        const timer = window.setInterval(() => {
            setWordIndex((prev) => (prev + 1) % FUN_WORDS.length);
        }, 1400);
        return () => window.clearInterval(timer);
    }, [isResolving]);

    // Prevent background page scroll bleeding while modal is open
    useEffect(() => {
        if (!isSourcePickerOpen) return;
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            document.body.style.overflow = prevOverflow;
        };
    }, [isSourcePickerOpen]);

    if (!isSourcePickerOpen) return null;

    const handleSelect = (stream: ShellStreamItem) => {
        openStream(stream);
    };

    return (
        <div
            className="source-picker-backdrop"
            onClick={closePicker}
            onWheel={(e) => e.stopPropagation()}
        >
            <div className="source-picker-modal" onClick={(e) => e.stopPropagation()}>
                <div className="source-picker-header">
                    <div className="source-picker-status">
                        {isResolving ? (
                            <span key={FUN_WORDS[wordIndex]} className="source-picker-fun-status">
                                {FUN_WORDS[wordIndex]}...
                            </span>
                        ) : (
                            <span className="source-picker-title">
                                {mediaType === 'tv' ? `S${seasonNumber || 1} E${episodeNumber || 1}` : mediaTitle}
                            </span>
                        )}
                    </div>
                    <button className="source-picker-close-btn" onClick={closePicker} aria-label="Close">
                        <X size={18} />
                    </button>
                </div>

                {allItems.length > 0 && (
                    <div className="source-picker-filter-row">
                        <DrawerDropdown
                            options={addonOptions}
                            value={selectedAddon}
                            onChange={setSelectedAddon}
                            ariaLabel="Filter streams by addon"
                        />
                        <StreamFilterMenu
                            value={streamFilters}
                            onChange={setStreamFilters}
                        />
                    </div>
                )}

                <div className="source-picker-body">
                    {isResolving && rankedStreams.length === 0 && (
                        <div className="source-picker-empty">
                            <div
                                style={{
                                    width: 32,
                                    height: 32,
                                    border: '3px solid rgba(255,255,255,0.1)',
                                    borderTopColor: '#3b82f6',
                                    borderRadius: '50%',
                                    animation: 'spin 0.8s linear infinite',
                                }}
                            />
                            <p>Querying addons and resolving media streams...</p>
                        </div>
                    )}

                    {!isResolving && resolutionError && rankedStreams.length === 0 && (
                        <div className="source-picker-empty">
                            <AlertCircle size={36} color="#ef4444" />
                            <p>{resolutionError}</p>
                        </div>
                    )}

                    {filteredItems.length > 0 ? (
                        filteredItems.map((item, idx) => {
                            const key = getStreamKey(item.stream) || String(idx);
                            const isFailed = failedStreamKeys.has(key);
                            return (
                                <StreamItem
                                    key={`${key}-${idx}`}
                                    stream={item.stream}
                                    ranked={item.ranked}
                                    isFailed={isFailed}
                                    onSelect={handleSelect}
                                />
                            );
                        })
                    ) : allItems.length > 0 && !isResolving ? (
                        <div className="source-picker-empty">
                            <p>No streams match the selected filters.</p>
                        </div>
                    ) : null}
                </div>
            </div>
        </div>
    );
};
