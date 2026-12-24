import React, { useEffect, useState } from 'react';
import { Blobatar } from '@blobatar/react';

export interface ProfileAvatarProps {
    seed: string;
    size: number;
    alt?: string;
    className?: string;
}

export function isCustomAvatarUrl(seed: string): boolean {
    return seed.trim().startsWith('https://');
}

export const ProfileAvatar: React.FC<ProfileAvatarProps> = ({
    seed,
    size,
    alt = 'Profile avatar',
    className,
}) => {
    const trimmed = (seed || '').trim();
    const isUrl = isCustomAvatarUrl(trimmed);
    const [imgFailed, setImgFailed] = useState(false);

    useEffect(() => {
        setImgFailed(false);
    }, [trimmed]);

    if (isUrl && !imgFailed) {
        return (
            <img
                src={trimmed}
                alt={alt}
                width={size}
                height={size}
                className={className}
                referrerPolicy="no-referrer"
                style={{
                    width: size,
                    height: size,
                    objectFit: 'cover',
                    borderRadius: '50%',
                    display: 'block',
                }}
                onError={() => setImgFailed(true)}
            />
        );
    }

    return <Blobatar name={trimmed || 'profile'} size={size} className={className} />;
};
