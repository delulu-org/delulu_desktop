import ISO6391 from 'iso-639-1';
import deluluLanguageNames from './languageNames.json';

/**
 * Standard Delulu language names dictionary (ISO-639-2 codes to localized names).
 */
export const STREMIO_LANGUAGE_NAMES: Record<string, string> = deluluLanguageNames;

/**
 * Priority mapping matching Delulu behavior: English is pinned to the top.
 */
export const LANGUAGE_PRIORITIES: Record<string, number> = {
    eng: 1,
};

/**
 * ISO-639-1 (2-letter) to canonical Delulu ISO-639-2 (3-letter) mapping.
 */
const TWO_TO_THREE_LETTER_MAP: Record<string, string> = {
    en: 'eng',
    es: 'spa',
    bn: 'ben',
    de: 'ger',
    fr: 'fre',
    it: 'ita',
    pt: 'por',
    ru: 'rus',
    ja: 'jpn',
    ko: 'kor',
    zh: 'zho',
    hi: 'hin',
    ar: 'ara',
    tr: 'tur',
    pl: 'pol',
    uk: 'ukr',
    nl: 'nld',
    sv: 'swe',
    da: 'dan',
    fi: 'fin',
    no: 'nor',
    cs: 'ces',
    el: 'ell',
    he: 'heb',
    hu: 'hun',
    ro: 'ron',
    th: 'tha',
    vi: 'vie',
    id: 'ind',
    fa: 'fas',
    ur: 'urd',
    ta: 'tam',
    te: 'tel',
    kn: 'kan',
    ml: 'mal',
    mr: 'mar',
    pa: 'pan',
    gu: 'guj',
    ms: 'msa',
    tl: 'fil',
    sk: 'slk',
    sl: 'slv',
    hr: 'hrv',
    sr: 'srp',
    bg: 'bul',
    ca: 'cat',
    et: 'est',
    lv: 'lav',
    lt: 'lit',
    sq: 'sqi',
    mk: 'mkd',
    bs: 'bos',
    is: 'isl',
    ga: 'gle',
    cy: 'cym',
    eu: 'eus',
    gl: 'glg',
    af: 'afr',
    sw: 'swa',
    am: 'amh',
    ne: 'nep',
    si: 'sin',
    my: 'mya',
    km: 'khm',
    lo: 'lao',
    ka: 'kat',
    hy: 'hye',
    az: 'aze',
    kk: 'kaz',
    uz: 'uzb',
    mn: 'mon',
};

/**
 * Alternative 3-letter codes mapped to canonical Delulu codes.
 */
const THREE_LETTER_ALIASES: Record<string, string> = {
    deu: 'ger',
    fra: 'fre',
    chi: 'zho',
    dut: 'nld',
    gre: 'ell',
    cze: 'ces',
    rum: 'ron',
    slo: 'slk',
    per: 'fas',
    bur: 'mya',
    tib: 'bod',
    geo: 'kat',
    arm: 'hye',
    alb: 'sqi',
    baq: 'eus',
    wel: 'cym',
    ice: 'isl',
    mac: 'mkd',
    may: 'msa',
};

export interface NormalizedLanguage {
    code: string;
    name: string;
}

/**
 * Normalizes any language code, regional tag, or language name into a canonical Delulu code & display name.
 * Prevents broken languages, duplicate language rows, and raw unformatted codes.
 */
export function normalizeLanguage(
    rawCode?: string | null,
    rawName?: string | null
): NormalizedLanguage {
    let code = (rawCode || '').trim().toLowerCase();
    const name = (rawName || '').trim();

    // Strip regional locale subtags (e.g. 'en-US' -> 'en', 'es-419' -> 'es', 'pt_BR' -> 'pt')
    if (code.includes('-') || code.includes('_')) {
        code = code.split(/[-_]/)[0];
    }

    // Resolve 2-letter to canonical 3-letter code
    if (TWO_TO_THREE_LETTER_MAP[code]) {
        code = TWO_TO_THREE_LETTER_MAP[code];
    } else if (THREE_LETTER_ALIASES[code]) {
        code = THREE_LETTER_ALIASES[code];
    }

    // If code is missing or still invalid, try to infer from English or native name
    if (!STREMIO_LANGUAGE_NAMES[code] && name) {
        const lowerName = name.toLowerCase();
        // Check if name directly matches a Delulu entry
        for (const [c, sName] of Object.entries(STREMIO_LANGUAGE_NAMES)) {
            if (sName.toLowerCase() === lowerName) {
                code = c;
                break;
            }
        }
        // Check if ISO-639-1 recognizes the English name
        if (!STREMIO_LANGUAGE_NAMES[code]) {
            const isoCode = ISO6391.getCode(name);
            if (isoCode && TWO_TO_THREE_LETTER_MAP[isoCode.toLowerCase()]) {
                code = TWO_TO_THREE_LETTER_MAP[isoCode.toLowerCase()];
            }
        }
    }

    // Determine clean display label
    let displayName = STREMIO_LANGUAGE_NAMES[code];
    if (displayName) {
        displayName = displayName.charAt(0).toUpperCase() + displayName.slice(1);
    } else if (name) {
        displayName = name.charAt(0).toUpperCase() + name.slice(1);
    } else if (code && code !== 'und') {
        displayName = code.toUpperCase();
    } else {
        displayName = 'Unknown';
    }

    return {
        code: code || 'und',
        name: displayName,
    };
}

/**
 * Canonical Delulu language list (from deluluLanguageNames.json), prioritizing English at the top,
 * exactly matching the language model in SubtitleModal.
 */
export const STREMIO_LANGUAGES = Object.entries(STREMIO_LANGUAGE_NAMES)
    .map(([code, name]) => {
        const displayName = name.charAt(0).toUpperCase() + name.slice(1);
        return { code, name: displayName };
    })
    .filter((item, index, self) => index === self.findIndex((t) => t.code === item.code))
    .sort((a, b) => {
        const prioA = LANGUAGE_PRIORITIES[a.code] ?? 0;
        const prioB = LANGUAGE_PRIORITIES[b.code] ?? 0;
        if (prioA !== prioB) return prioB - prioA;
        return a.name.localeCompare(b.name);
    });

/**
 * Clean list of canonical language display names for settings dropdowns matching SubtitleModal.
 */
export const PREFERRED_SUB_LANGUAGES: string[] = STREMIO_LANGUAGES.map((l) => l.name);

/**
 * Standard audio track options for the Delulu player: 'Original' followed by all canonical languages.
 */
export const PREFERRED_AUDIO_LANGUAGES: string[] = ['Original', ...PREFERRED_SUB_LANGUAGES];

export { ISO6391 };

/**
 * Maps a canonical language code (e.g. 'eng', 'ben', 'spa') or full name to the standard display name.
 */
export function langCodeToName(code?: string | null, fallback: string = 'English'): string {
    if (!code) return fallback;
    const trimmed = code.trim();
    if (trimmed.toLowerCase() === 'original') return 'Original';

    const normalized = normalizeLanguage(trimmed, trimmed);
    if (normalized.code !== 'und') {
        return normalized.name;
    }

    const match = STREMIO_LANGUAGES.find(
        (l) => l.code === trimmed.toLowerCase() || l.name.toLowerCase() === trimmed.toLowerCase()
    );
    return match ? match.name : fallback;
}

/**
 * Maps a language display name (e.g. 'English', 'বাংলা') to a canonical 3-letter language code ('eng', 'ben').
 */
export function langNameToCode(name?: string | null, fallback: string = 'eng'): string {
    if (!name) return fallback;
    const trimmed = name.trim();
    if (trimmed.toLowerCase() === 'original') return 'original';

    // Direct lookup in STREMIO_LANGUAGES by display name
    const match = STREMIO_LANGUAGES.find(
        (l) => l.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (match) return match.code;

    // Fallback through normalizeLanguage
    const norm = normalizeLanguage(trimmed, trimmed);
    if (norm.code !== 'und') return norm.code;

    return fallback;
}
