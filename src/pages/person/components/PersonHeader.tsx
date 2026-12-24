import React, { useState } from 'react';
import { open as openExternal } from '@tauri-apps/plugin-shell';
import type { PersonPayload } from '@delulu/shell';
import instagramIcon from '../../../assets/svg/instagram.svg';
import twitterIcon from '../../../assets/svg/x-formerly-twitter.svg';
import imdbIcon from '../../../assets/svg/imdb.svg';
import youtubeIcon from '../../../assets/svg/youtube.svg';

function formatBirthMeta(birthday: string | null, deathday: string | null): {
    formattedDate: string | null;
    summaryLine: string | null;
} {
    if (!birthday) return { formattedDate: null, summaryLine: null };
    const birth = new Date(`${birthday}T00:00:00Z`);
    if (Number.isNaN(birth.getTime())) {
        return { formattedDate: birthday, summaryLine: `Born ${birthday}` };
    }

    const formatted = birth.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC',
    });

    const end = deathday ? new Date(`${deathday}T00:00:00Z`) : new Date();
    let age = end.getUTCFullYear() - birth.getUTCFullYear();
    const m = end.getUTCMonth() - birth.getUTCMonth();
    if (m < 0 || (m === 0 && end.getUTCDate() < birth.getUTCDate())) {
        age -= 1;
    }

    const ageLabel = age >= 0 ? ` (${deathday ? `died aged ${age}` : age})` : '';
    return {
        formattedDate: formatted,
        summaryLine: `Born ${formatted}${ageLabel}`,
    };
}

function youtubeUrl(handleOrId: string): string {
    if (handleOrId.startsWith('http')) return handleOrId;
    if (handleOrId.startsWith('UC') && handleOrId.length >= 22) {
        return `https://www.youtube.com/channel/${handleOrId}`;
    }
    const clean = handleOrId.replace(/^@/, '');
    return `https://www.youtube.com/@${clean}`;
}

async function handleExternalClick(e: React.MouseEvent<HTMLAnchorElement>, url: string) {
    e.preventDefault();
    try {
        await openExternal(url);
    } catch {
        window.open(url, '_blank', 'noopener,noreferrer');
    }
}

interface PersonHeaderProps {
    person: PersonPayload;
}

export const PersonHeader: React.FC<PersonHeaderProps> = ({ person }) => {
    const [bioModalOpen, setBioModalOpen] = useState(false);

    React.useEffect(() => {
        if (!bioModalOpen) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setBioModalOpen(false);
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [bioModalOpen]);

    const { formattedDate, summaryLine } = formatBirthMeta(person.birthday, person.deathday);
    const subtitleParts = [
        person.known_for_department,
        summaryLine,
        person.place_of_birth,
    ].filter(Boolean);

    const socials = [
        person.external_ids.instagram_id && {
            key: 'instagram',
            label: 'Instagram',
            icon: instagramIcon,
            url: `https://www.instagram.com/${person.external_ids.instagram_id}`,
        },
        person.external_ids.twitter_id && {
            key: 'twitter',
            label: 'X (Twitter)',
            icon: twitterIcon,
            url: `https://x.com/${person.external_ids.twitter_id}`,
        },
        person.external_ids.imdb_id && {
            key: 'imdb',
            label: 'IMDb',
            icon: imdbIcon,
            url: `https://www.imdb.com/name/${person.external_ids.imdb_id}/`,
        },
        person.external_ids.youtube_id && {
            key: 'youtube',
            label: 'YouTube',
            icon: youtubeIcon,
            url: youtubeUrl(person.external_ids.youtube_id),
        },
    ].filter(Boolean) as Array<{ key: string; label: string; icon: string; url: string }>;

    const bio = person.biography?.trim() ?? '';
    const isLongBio = bio.length > 260;

    return (
        <header className="person-hero">
            <div className="person-portrait-frame">
                {person.profile_path ? (
                    <img
                        src={person.profile_path}
                        alt={person.name}
                        className="person-portrait"
                        decoding="async"
                    />
                ) : (
                    <div className="person-portrait-fallback" aria-hidden="true">
                        <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4">
                            <circle cx="12" cy="8" r="4" />
                            <path d="M4 20c0-4 4-6 8-6s8 2 8 6" />
                        </svg>
                    </div>
                )}
            </div>

            <div className="person-meta-col">
                <h1 className="person-name">{person.name}</h1>

                {subtitleParts.length > 0 && (
                    <p className="person-subtitle">{subtitleParts.join(' \u00b7 ')}</p>
                )}

                {socials.length > 0 && (
                    <div className="person-socials">
                        {socials.map((s) => (
                            <a
                                key={s.key}
                                href={s.url}
                                className="person-social-btn"
                                aria-label={s.label}
                                data-tooltip={s.label}
                                onClick={(e) => handleExternalClick(e, s.url)}
                            >
                                <img src={s.icon} alt="" aria-hidden="true" />
                            </a>
                        ))}
                    </div>
                )}

                {bio && (
                    <div className="person-bio-block">
                        <p className={`person-bio ${isLongBio ? 'clamped' : ''}`}>
                            {bio}
                        </p>
                        {isLongBio && (
                            <button
                                type="button"
                                className="person-bio-toggle"
                                onClick={() => setBioModalOpen(true)}
                            >
                                Read more
                            </button>
                        )}
                    </div>
                )}

                <dl className="person-facts">
                    <div className="person-fact">
                        <dt>Known Credits</dt>
                        <dd>{person.credits.length}</dd>
                    </div>
                    {formattedDate && (
                        <div className="person-fact">
                            <dt>Birthday</dt>
                            <dd>{formattedDate}</dd>
                        </div>
                    )}
                    {person.place_of_birth && (
                        <div className="person-fact">
                            <dt>Place of Birth</dt>
                            <dd>{person.place_of_birth}</dd>
                        </div>
                    )}
                    {person.also_known_as.length > 0 && (
                        <div className="person-fact">
                            <dt>Also Known As</dt>
                            <dd>{person.also_known_as[0]}</dd>
                        </div>
                    )}
                </dl>
            </div>

            {bioModalOpen && (
                <div
                    className="person-bio-modal-backdrop"
                    onClick={() => setBioModalOpen(false)}
                    role="dialog"
                    aria-modal="true"
                    aria-label={`${person.name} Biography`}
                >
                    <div className="person-bio-modal" onClick={(e) => e.stopPropagation()}>
                        <div className="person-bio-modal-head">
                            <h2 className="person-bio-modal-title">{person.name}</h2>
                            <button
                                type="button"
                                className="person-bio-modal-close"
                                onClick={() => setBioModalOpen(false)}
                                aria-label="Close biography"
                            >
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                                    <path d="M18 6L6 18M6 6l12 12" />
                                </svg>
                            </button>
                        </div>
                        <div className="person-bio-modal-body">
                            <p>{bio}</p>
                        </div>
                    </div>
                </div>
            )}
        </header>
    );
};
