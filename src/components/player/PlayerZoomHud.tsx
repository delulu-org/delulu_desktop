import React from 'react';
import { ZoomIn } from 'lucide-react';

export interface PlayerZoomHudProps {
    /** mpv video-zoom value (0 = fit); null = hidden */
    zoom: number | null;
}

export const PlayerZoomHud: React.FC<PlayerZoomHudProps> = ({ zoom }) => {
    if (zoom === null) return null;

    // mpv video-zoom is a base-2 scale exponent: 0.1 ≈ +7% per step
    const percent = Math.round(Math.pow(2, zoom) * 100);

    return (
        <div className="delulu-hud delulu-volume-hud">
            <div className="delulu-hud-icon">
                <ZoomIn size={26} />
            </div>
            <div className="delulu-hud-text">{percent}%</div>
            <div className="delulu-hud-meter">
                <span
                    className={`delulu-hud-meter-fill ${zoom > 1 ? 'is-boosted' : ''}`}
                    style={{ width: `${Math.min(100, (zoom / 3) * 100)}%` }}
                />
            </div>
        </div>
    );
};
