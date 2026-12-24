import type { AudioTrackItem, EmbeddedSubtitleTrack, SubtitleItem } from '@delulu/shell';
import { normalizeLanguage } from './languages';

export function parseSubtitleSizeScale(sizeStr?: string): number {
    if (!sizeStr) return 1.0;
    const clean = sizeStr.replace('%', '').trim();
    const parsed = parseFloat(clean);
    if (!Number.isNaN(parsed) && parsed > 0) {
        return parsed / 100.0;
    }
    return 1.0;
}

/**
 * Deterministically select the best audio track matching target/preferred language,
 * falling back to original language and container defaults without relying on rip tags.
 */
export function selectMatchingAudioTrack(
    tracks: AudioTrackItem[],
    targetLang: string,
    originalLanguage: string | null
): AudioTrackItem | undefined {
    if (!tracks || tracks.length === 0) return undefined;

    const isPrefOriginal = !targetLang || targetLang.toLowerCase() === 'original';
    const candidates = isPrefOriginal ? [originalLanguage] : [targetLang, originalLanguage];

    for (const lang of candidates) {
        if (!lang) continue;
        const code = normalizeLanguage(lang, lang).code;
        if (code && code !== 'und') {
            const match = tracks.find(
                (t) => normalizeLanguage(t.lang, t.title).code === code
            );
            if (match) return match;
        }
    }

    return (
        tracks.find((t) => t.isDefault || (t as any).is_default) ||
        tracks.find((t) => t.selected) ||
        tracks[0]
    );
}

/**
 * Filter and prioritize subtitle tracks matching preferredLang (embedded tracks first).
 */
export function selectMatchingSubtitles(
    candidates: SubtitleItem[],
    preferredLang: string
): SubtitleItem[] {
    if (!candidates || candidates.length === 0) return [];
    const targetNorm = normalizeLanguage(preferredLang, preferredLang);
    const matches = candidates.filter(
        (s) => normalizeLanguage(s.lang_code, s.language).code === targetNorm.code
    );

    // Prioritize embedded container tracks first (guaranteed sync + 0 network risk)
    return matches.sort((a, b) => {
        const aEmb = a.source === 'EMBEDDED' || a.url.startsWith('embedded:');
        const bEmb = b.source === 'EMBEDDED' || b.url.startsWith('embedded:');
        if (aEmb && !bEmb) return -1;
        if (!aEmb && bEmb) return 1;
        return 0;
    });
}

/**
 * Merge container embedded subtitle tracks into the existing subtitle list without duplicates.
 */
export function mergeEmbeddedSubtitles(
    current: SubtitleItem[],
    embedded: EmbeddedSubtitleTrack[]
): { list: SubtitleItem[]; changed: boolean } {
    const next = [...current];
    let changed = false;

    for (const track of embedded) {
        const norm = normalizeLanguage(track.lang, track.lang);
        const title = track.title || `Track ${track.id} (${norm.name})`;
        const url = `embedded:${track.id}`;
        const id = `embedded-${track.id}`;

        const exists = next.some((s) => {
            if (s.url === url || s.id === id) return true;
            const sNorm = normalizeLanguage(s.lang_code, s.language);
            const sTitle = (s.title || '').trim().toLowerCase();
            return sNorm.code === norm.code && sTitle === title.trim().toLowerCase();
        });

        if (!exists) {
            next.push({
                id,
                source: 'EMBEDDED',
                url,
                lang_code: norm.code,
                language: norm.name,
                title,
                format: track.codec || 'embedded',
            });
            changed = true;
        }
    }

    return { list: next, changed };
}
