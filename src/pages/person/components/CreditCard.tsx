import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { PersonCreditItem } from '@delulu/shell';
import { isImageLoaded, markImageLoaded } from '../../../services/imageCache';

interface CreditCardProps {
    item: PersonCreditItem;
    roleMode?: 'character' | 'job' | 'auto';
}

export const CreditCard: React.FC<CreditCardProps> = ({ item, roleMode = 'auto' }) => {
    const navigate = useNavigate();
    const posterUrl = item.poster_path ?? '';
    const [loaded, setLoaded] = useState(() => (posterUrl ? isImageLoaded(posterUrl) : false));

    const roleLabel =
        roleMode === 'job'
            ? item.job
            : roleMode === 'character'
              ? item.character
              : item.character || item.job;

    const subline = [item.release_year, roleLabel].filter(Boolean).join(' \u00b7 ');

    return (
        <button
            type="button"
            className="person-credit-card"
            onClick={() => navigate(`/details/${item.media_type}/${item.id}`)}
        >
            <div className="person-credit-poster-wrap">
                {posterUrl ? (
                    <img
                        src={posterUrl}
                        alt={item.title}
                        loading="lazy"
                        decoding="async"
                        draggable={false}
                        className={`person-credit-poster ${loaded ? 'loaded' : ''}`}
                        onLoad={() => {
                            markImageLoaded(posterUrl);
                            setLoaded(true);
                        }}
                    />
                ) : (
                    <div className="person-credit-placeholder" aria-hidden="true">
                        <span>{item.media_type === 'tv' ? 'TV' : 'FILM'}</span>
                    </div>
                )}
            </div>
            <span className="person-credit-title" title={item.title}>
                {item.title}
            </span>
            {subline && (
                <span className="person-credit-meta" title={subline}>
                    {subline}
                </span>
            )}
        </button>
    );
};
