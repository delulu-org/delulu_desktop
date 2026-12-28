import type {
    PopcornmeterRating,
    PopcornmeterState,
    TomatometerRating,
    TomatometerState,
} from '@delulu/shell';
import rottenSvg from '../../assets/ratings/rotten-tomatoes.svg';
import freshSvg from '../../assets/ratings/tomatometer-fresh-badge.svg';
import certifiedFreshSvg from '../../assets/ratings/certified-fresh-badge.svg';
import tippedSvg from '../../assets/ratings/popcornmeter-tipped-badge.svg';
import uprightSvg from '../../assets/ratings/popcornmeter-upright-badge.svg';
import verifiedHotSvg from '../../assets/ratings/verified-hot-badge.svg';
import metacriticSvg from '../../assets/ratings/metacritic.svg';
import './ratings.css';

const TOMATOMETER_ICONS: Record<TomatometerState, string> = {
    rotten: rottenSvg,
    fresh: freshSvg,
    certified_fresh: certifiedFreshSvg,
};

const POPCORNMETER_ICONS: Record<PopcornmeterState, string> = {
    tipped: tippedSvg,
    full: uprightSvg,
    verified_hot: verifiedHotSvg,
};

function SvgScoreBadge({
    iconSrc,
    label,
    ariaLabel,
    className = '',
}: {
    iconSrc: string;
    label: string;
    ariaLabel: string;
    className?: string;
}) {
    return (
        <div className={`rating-badge-container ${className}`} aria-label={ariaLabel}>
            <img src={iconSrc} alt="" className="rating-badge-icon" draggable={false} />
            <span className="rating-badge-text">{label}</span>
        </div>
    );
}

export function TomatometerBadge({
    rating,
    className = '',
}: {
    rating?: TomatometerRating | null;
    className?: string;
}) {
    if (!rating || rating.score < 0 || rating.score > 100) return null;
    const icon = TOMATOMETER_ICONS[rating.state];
    if (!icon) return null;
    return (
        <SvgScoreBadge
            iconSrc={icon}
            label={`${rating.score}%`}
            ariaLabel={`Tomatometer: ${rating.score}% (${rating.state.replace('_', ' ')})`}
            className={className}
        />
    );
}

export function PopcornmeterBadge({
    rating,
    className = '',
}: {
    rating?: PopcornmeterRating | null;
    className?: string;
}) {
    if (!rating || rating.score < 0 || rating.score > 100) return null;
    const icon = POPCORNMETER_ICONS[rating.state];
    if (!icon) return null;
    return (
        <SvgScoreBadge
            iconSrc={icon}
            label={`${rating.score}%`}
            ariaLabel={`Popcornmeter: ${rating.score}% (${rating.state.replace('_', ' ')})`}
            className={className}
        />
    );
}

export function MetacriticBadge({
    score,
    className = '',
}: {
    score?: number | null;
    className?: string;
}) {
    if (score == null || score < 0 || score > 100) return null;
    return (
        <SvgScoreBadge
            iconSrc={metacriticSvg}
            label={String(score)}
            ariaLabel={`Metacritic score: ${score}`}
            className={className}
        />
    );
}
