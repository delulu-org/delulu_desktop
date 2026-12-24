// ============================================================================
// Delulu Desktop - Stream Item Component
// Reusable individual stream row for Source Picker Modal & Player Drawer
// 100% Typed 1-to-1 Core domain rendering (no regex, no empty badge renders)
// ============================================================================

import React, { memo } from 'react';
import { Play, HardDrive, Wifi, Users, Check } from 'lucide-react';
import type { StreamItem as ShellStreamItem } from '@delulu/shell';
import {
    parseCoreStream,
    type RankedStream,
    type TypedStream,
} from '../../utils/streamSelector';
import './StreamItem.css';

export interface StreamItemProps {
    stream: ShellStreamItem;
    ranked?: RankedStream;
    isSelected?: boolean;
    isFailed?: boolean;
    onSelect: (stream: ShellStreamItem) => void;
    className?: string;
}

export const StreamItem: React.FC<StreamItemProps> = memo(function StreamItem({
    stream,
    ranked,
    isSelected = false,
    isFailed = false,
    onSelect,
    className = '',
}) {
    const typed: TypedStream = ranked?.typed || parseCoreStream(stream);

    const displayName = typed.addonName || stream.name || 'Source';
    const displayTitle = typed.title && typed.title !== displayName ? typed.title : null;

    return (
        <div
            className={`source-item-card ${isSelected ? 'is-selected' : ''} ${isFailed ? 'is-failed' : ''} ${className}`}
            onClick={() => onSelect(stream)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelect(stream);
                }
            }}
        >
            <div className="source-item-left">
                <div className="source-item-title">
                    {displayName}
                </div>

                <div className="source-badges-row">
                    {isFailed && (
                        <span className="badge-meta badge-failed">
                            [Unavailable · Playback failed]
                        </span>
                    )}
                    {typed.resolution !== 'unknown' && (
                        <span className="badge-meta">
                            {typed.resolution.toUpperCase()}
                        </span>
                    )}
                    <span className="badge-meta">
                        {typed.streamType === 'torrent' ? (
                            <>
                                <HardDrive size={11} />
                                Torrent
                            </>
                        ) : (
                            <>
                                <Wifi size={11} />
                                Direct HTTP
                            </>
                        )}
                    </span>
                    {typed.streamType === 'torrent' && typeof typed.seeders === 'number' && typed.seeders > 0 && (
                        <span className="badge-meta">
                            <Users size={11} />
                            {typed.seeders} seeds
                        </span>
                    )}
                    {typed.mediaFormat && (
                        <span className="badge-meta">
                            {typed.mediaFormat.toUpperCase()}
                        </span>
                    )}
                    {typed.codec && (
                        <span className="badge-meta">
                            {typed.codec.toUpperCase()}
                        </span>
                    )}
                    {typed.hdrFormat && (
                        <span className="badge-meta">
                            {typed.hdrFormat.toUpperCase()}
                        </span>
                    )}
                    {typed.audioFormat && (
                        <span className="badge-meta">
                            {typed.audioFormat.toUpperCase()}
                        </span>
                    )}
                    {typed.formattedSize && (
                        <span className="badge-meta">
                            {typed.formattedSize}
                        </span>
                    )}
                </div>

                {displayTitle && (
                    <div className="source-item-desc" title={displayTitle}>
                        {displayTitle}
                    </div>
                )}
            </div>

            <div className="source-item-right">
                <div className="source-play-icon">
                    {isSelected ? <Check size={15} /> : <Play size={13} fill="currentColor" />}
                </div>
            </div>
        </div>
    );
});

export default StreamItem;
