interface AddonNavIconProps {
    size?: number;
    className?: string;
    strokeWidth?: number;
}

export function AddonNavIcon({
    size = 24,
    className = '',
    strokeWidth = 1.8,
}: AddonNavIconProps) {
    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
            className={`nav-addon-icon ${className}`}
        >
            <path d="M4 7a1 1 0 0 1 1 -1h4a1 1 0 0 0 1 -1a2 2 0 1 1 4 0a1 1 0 0 0 1 1h4a1 1 0 0 1 1 1v4a1 1 0 0 0 1 1a2 2 0 1 1 0 4a1 1 0 0 0 -1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1a2 2 0 1 0 -4 0a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1v-4a1 1 0 0 1 1 -1a2 2 0 1 0 0 -4a1 1 0 0 1 -1 -1v-4" />
        </svg>
    );
}

