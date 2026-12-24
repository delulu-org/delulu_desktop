import type { MediaCard } from '@delulu/shell';
import { MediaLogo } from '../../../common_comps';
import './Top3Card.css';

interface Top3CardProps {
    item: MediaCard;
    index: number;
    onNavigate: (type: 'movie' | 'tv', id: number) => void;
}

export function Top3Card({ item, index, onNavigate }: Top3CardProps) {
    const backdrop = item.backdrop_path ?? item.poster_path ?? '';
    const ratingText = item.rating != null && Number.isFinite(item.rating) && item.rating > 0
        ? ` · ★ ${item.rating.toFixed(1)}` : '';

    return (
        <button
            className="top3-card"
            onClick={() => onNavigate(item.media_type as 'movie' | 'tv', item.id)}
            aria-label={`Open ${item.title}`}
        >
            <span className="top3-rank-bg" aria-hidden="true">{index + 1}</span>
            <div className="top3-media">
                <img className="top3-poster" src={backdrop} alt={item.title} loading="lazy" decoding="async" />
                <div className="top3-overlay" />
                <div className="top3-meta">
                    <MediaLogo
                        src={item.logo_url}
                        title={item.title}
                        size="card"
                    />
                    <span className="top3-subtitle">
                        {item.media_type.toUpperCase()}{item.release_year ? ` · ${item.release_year}` : ''}{ratingText}
                    </span>
                </div>
            </div>
        </button>
    );
}
