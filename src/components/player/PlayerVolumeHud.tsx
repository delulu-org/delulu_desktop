import React from 'react';
import { Volume2, Volume1, VolumeX } from 'lucide-react';

export interface VolumeHudState {
    level: number;
    muted: boolean;
}

export interface PlayerVolumeHudProps {
    volumeHud: VolumeHudState | null;
}

export const PlayerVolumeHud: React.FC<PlayerVolumeHudProps> = ({ volumeHud }) => {
    if (!volumeHud) return null;

    const isBoosted = volumeHud.level > 100;
    const meterPercent = volumeHud.muted ? 0 : Math.min(100, (volumeHud.level / 150) * 100);

    return (
        <div className="delulu-hud delulu-volume-hud">
            <div className="delulu-hud-icon">
                {volumeHud.muted || volumeHud.level === 0 ? (
                    <VolumeX size={26} />
                ) : volumeHud.level < 50 ? (
                    <Volume1 size={26} />
                ) : (
                    <Volume2 size={26} />
                )}
            </div>
            <div className="delulu-hud-text">
                {volumeHud.muted ? 'Muted' : `${Math.round(volumeHud.level)}%`}
            </div>
            <div className="delulu-hud-meter">
                <span
                    className={`delulu-hud-meter-fill ${isBoosted ? 'is-boosted' : ''}`}
                    style={{ width: `${meterPercent}%` }}
                />
            </div>
        </div>
    );
};
