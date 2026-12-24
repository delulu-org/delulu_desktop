import React from 'react';
import { SkipForward, SkipBack } from 'lucide-react';

export interface SeekHudState {
    direction: 'forward' | 'backward';
    seconds: number;
}

export interface PlayerSeekHudProps {
    seekHud: SeekHudState | null;
}

export const PlayerSeekHud: React.FC<PlayerSeekHudProps> = ({ seekHud }) => {
    if (!seekHud) return null;

    return (
        <div
            key={seekHud.direction}
            className={`delulu-hud delulu-seek-hud ${seekHud.direction}`}
        >
            {seekHud.direction === 'forward' ? (
                <SkipForward size={22} />
            ) : (
                <SkipBack size={22} />
            )}
            <span>
                {seekHud.direction === 'forward' ? '+' : '-'}
                {seekHud.seconds}s
            </span>
        </div>
    );
};
