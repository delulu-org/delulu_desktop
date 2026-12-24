import React, { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Info, Check, Trash2 } from 'lucide-react';
import { useWatchingStore, type ContinueWatchingItem } from '../../../store/useWatchingStore';
import './ContinueWatchingMenu.css';

interface ContinueWatchingMenuProps {
    item: ContinueWatchingItem;
    position: { x: number; y: number };
    onClose: () => void;
    onRemove: (e: React.MouseEvent, item: ContinueWatchingItem) => void;
}

export const ContinueWatchingMenu: React.FC<ContinueWatchingMenuProps> = ({
    item,
    position,
    onClose,
    onRemove,
}) => {
    const navigate = useNavigate();
    const menuRef = useRef<HTMLDivElement | null>(null);

    const metaKey = `${item.media_type}:${item.id}`;
    const meta = useWatchingStore((s) => s.watchedMeta.get(metaKey));

    useEffect(() => {
        if (!meta) {
            void useWatchingStore.getState().fetchMetaStatus(item.media_type, item.id);
        }
    }, [item.media_type, item.id, meta]);

    const isItemWatched = (() => {
        if (!meta?.watched) return false;
        if (item.media_type === 'movie') return Boolean(meta.watched.title_watched);
        if (item.season_number && item.episode_number) {
            return Boolean(
                meta.watched.episodes?.[item.season_number]?.includes(item.episode_number),
            );
        }
        return Boolean(meta.watched.title_watched);
    })();

    useEffect(() => {
        const onOutside = (e: MouseEvent) => {
            if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
                onClose();
            }
        };
        const onEsc = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        const onScroll = () => onClose();

        document.addEventListener('mousedown', onOutside);
        document.addEventListener('keydown', onEsc);
        window.addEventListener('scroll', onScroll, true);
        return () => {
            document.removeEventListener('mousedown', onOutside);
            document.removeEventListener('keydown', onEsc);
            window.removeEventListener('scroll', onScroll, true);
        };
    }, [onClose]);

    const handleToggleWatched = async (e: React.MouseEvent) => {
        e.stopPropagation();
        onClose();
        const store = useWatchingStore.getState();
        const action = isItemWatched ? 'unmark' : 'mark';
        const isEpisode = Boolean(item.media_type === 'tv' && item.season_number && item.episode_number);
        const mutationItems = isEpisode
            ? [{ season: item.season_number!, episode: item.episode_number! }]
            : [{ season: -1, episode: -1 }];

        await store.mutateWatched(item.media_type, item.id, action, mutationItems, {
            id: item.id,
            media_type: item.media_type,
            title: item.title,
            poster_path: item.poster_path,
            release_year: item.release_year,
        });

        if (isItemWatched) {
            await store.removeItem(item.media_type, item.id, item.season_number, item.episode_number);
        }
    };

    const left = Math.min(position.x, window.innerWidth - 196);
    const top = Math.min(position.y, window.innerHeight - 136);

    return (
        <div
            ref={menuRef}
            className="cw-context-menu"
            style={{ left, top }}
            role="menu"
            onClick={(e) => e.stopPropagation()}
            onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
            }}
        >
            <button
                type="button"
                role="menuitem"
                className="cw-menu-item"
                onClick={(e) => {
                    e.stopPropagation();
                    onClose();
                    navigate(`/details/${item.media_type}/${item.id}`);
                }}
            >
                <Info size={14} />
                <span>Go to details</span>
            </button>

            <button
                type="button"
                role="menuitem"
                className="cw-menu-item"
                onClick={handleToggleWatched}
            >
                <Check size={14} className={isItemWatched ? 'is-active' : ''} />
                <span>{isItemWatched ? 'Mark as unwatched' : 'Mark as watched'}</span>
            </button>

            <button
                type="button"
                role="menuitem"
                className="cw-menu-item is-danger"
                onClick={(e) => {
                    onClose();
                    onRemove(e, item);
                }}
            >
                <Trash2 size={14} />
                <span>Remove</span>
            </button>
        </div>
    );
};
