import type { MediaCard } from '@delulu/shell';
import './CuratedCard.css';

interface CuratedCardProps {
    item: MediaCard;
    onClick: (id: number) => void;
}

export function CuratedCard({ item, onClick }: CuratedCardProps) {
    return (
        <button
            className="curated-card"
            onClick={() => onClick(item.id)}
            aria-label={`Open ${item.title}`}
        >
            {item.poster_path && (
                <img
                    className="curated-card__img"
                    src={item.poster_path}
                    alt={item.title}
                    loading="lazy"
                />
            )}
            <div className="curated-card__meta">
                <strong>{item.title}</strong>
                {item.rating != null && <span>{item.rating.toFixed(1)} rating</span>}
            </div>
        </button>
    );
}
