// ============================================================================
// Delulu Desktop - Virtual Curve Button Component
// Toggles IMAX Curved Display GLSL shader hook in MPV
// ============================================================================

import React, { memo } from 'react';

interface VirtualCurveButtonProps {
    active: boolean;
    onClick: () => void;
    className?: string;
}

export const VirtualCurveButton: React.FC<VirtualCurveButtonProps> = memo(
    function VirtualCurveButton({ active, onClick, className = '' }) {
        return (
            <button
                type="button"
                className={`frame-btn ${className}`}
                onClick={(e) => {
                    e.currentTarget.blur();
                    onClick();
                }}
                title={
                    active
                        ? 'Virtual Curve (Active) - Click for Flat Screen'
                        : 'Virtual Curve (Inactive) - Click to Enable'
                }
                aria-label="Virtual Curve"
            >
                {active ? (
                    /* 2nd State: Square / Flat Screen */
                    <svg
                        width="20"
                        height="20"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    >
                        <rect x="3" y="5.5" width="18" height="13" rx="1.5" />
                    </svg>
                ) : (
                    /* Default State (1st Shape): Virtual Curve Screen */
                    <svg
                        width="20"
                        height="20"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    >
                        <path d="M 4 5 Q 12 8.5 20 5 C 20.6 5 21 5.4 21 6 L 21 18 C 21 18.6 20.6 19 20 19 Q 12 15.5 4 19 C 3.4 19 3 18.6 3 18 L 3 6 C 3 5.4 3.4 5 4 5 Z" />
                    </svg>
                )}
            </button>
        );
    }
);

export default VirtualCurveButton;
