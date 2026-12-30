// ============================================================================
// Delulu Desktop - Core Player Store (Zustand)
// Strictly manages libmpv playback state, active media session, & track selection
// ============================================================================

import { create } from 'zustand';
import {
    delulu,
    type StreamItem,
    type SubtitleItem,
    type PlayerConfig,
    type ProfilePreferences,
    type StreamMetadataPayload,
    type EmbeddedSubtitleTrack,
    type AudioTrackItem,
    type VideoTrackItem,
    type EpisodeItem,
} from '@delulu/shell';
import type { DeluluSkipResponse } from '../utils/delulu-skip';
import { resolveNextAiredEpisodeForPlayer, seedEpisodeCachesFromMeta } from '../utils/episodeCache';
import { useSkipStore } from './useSkipStore';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { normalizeLanguage } from '../utils/languages';
import {
    mergeEmbeddedSubtitles,
    parseSubtitleSizeScale,
    selectMatchingAudioTrack,
    selectMatchingSubtitles,
} from '../utils/trackSelector';
import { useSettingsStore } from './useSettingsStore';
import { useWatchingStore } from './useWatchingStore';
import { usePlayerMetaStore } from './usePlayerMetaStore';
import { useStreamStore } from './useStreamStore';
import { showToast } from '../components/toast';

export interface PlayMediaOptions {
    mediaType: 'movie' | 'tv';
    id: string | number; // tmdb_id or item_id
    title?: string;
    posterPath?: string | null;
    seasonNumber?: number;
    episodeNumber?: number;
    startTime?: number;
    /** Keep the Player UI & Source Drawer open instead of exiting to SourcePickerModal when auto-play is off. */
    preferDrawer?: boolean;
    /** Pre-selected stream picked from the drawer while another episode was playing; skips re-resolving. */
    initialStream?: StreamItem;
}

export interface PlayerStoreState {
    // Visibility & playback state
    isOpen: boolean;
    isVideoReady: boolean;
    isPlaying: boolean;
    isBuffering: boolean;
    isEnded: boolean;
    currentTime: number;
    pendingSeekTarget: { target: number; expiresAt: number } | null;
    bufferedTime: number;
    duration: number;
    volume: number;
    zoom: number;

    // Active media session metadata
    mediaTitle: string;
    mediaSubtitle: string;
    mediaType: 'movie' | 'tv';
    tmdbId: string;
    isTrailer: boolean;
    originalLanguage: string | null;
    posterPath: string | null;
    backdropPath: string | null;
    logoUrl: string | null;
    releaseYear: string | null;
    seasonNumber?: number;
    episodeNumber?: number;

    // Continue Watching & Resume state
    pendingResumeTime: number | null;
    lastSavedTimeSec: number;
    lastSavedTimestamp: number;
    streamMetadata: StreamMetadataPayload | null;

    // Audio Tracks
    audioTracks: AudioTrackItem[];
    activeAudioTrackId: number | null;
    selectedAudioLang: string | null;
    hasAutoSelectedAudio: boolean;
    userHasSelectedAudioTrack: boolean;

    // Video Quality Tracks (HLS variants)
    videoTracks: VideoTrackItem[];
    activeVideoTrackId: number | null;

    // Subtitles
    subtitles: SubtitleItem[];
    isResolvingSubtitles: boolean;
    hasFetchedSubtitles: boolean;
    activeSubtitleId: string | null;
    userHasTurnedOffSubtitles: boolean;
    subDelay: number;
    subScale: number;
    subPosition: number;

    // DeluluSkip & Next Episode
    skipData: DeluluSkipResponse | null;
    nextEpisode: EpisodeItem | null;
    dismissedSkipKeys: string[];
    isNextEpisodeDismissed: boolean;

    // Actions
    playMedia: (options: PlayMediaOptions) => Promise<void>;
    playNextEpisode: (markCurrentWatched: boolean) => Promise<void>;
    dismissSkipSegment: (key: string) => void;
    dismissNextEpisode: () => void;
    playTrailer: (options: {
        title: string;
        trailerUrl?: string;
        fetchUrl?: () => Promise<string | null>;
        posterPath?: string | null;
        backdropPath?: string | null;
        logoUrl?: string | null;
    }) => Promise<void>;
    openStream: (
        stream: StreamItem,
        options?: { isFallback?: boolean; preserveTime?: boolean }
    ) => Promise<void>;
    closePlayer: () => Promise<void>;
    handleStreamFailure: (failedStream: StreamItem, reason?: string) => Promise<void>;

    fetchSubtitles: (
        mediaType: string,
        id: string | number,
        seasonNumber?: number,
        episodeNumber?: number
    ) => Promise<void>;
    addEmbeddedSubtitles: (embedded: EmbeddedSubtitleTrack[]) => void;
    applySubtitlePreferences: (customPrefs?: Partial<ProfilePreferences>) => Promise<void>;
    autoSelectPreferredSubtitle: (preferredLang?: string, list?: SubtitleItem[]) => Promise<void>;
    setActiveSubtitleId: (id: string | null) => void;
    setSubDelay: (seconds: number) => void;
    setSubScale: (scale: number) => void;
    setSubPosition: (pixels: number) => void;

    setAudioTrack: (id: number) => Promise<void>;
    autoSelectPreferredAudio: (tracks?: AudioTrackItem[]) => void;
    setVideoTrack: (id: number) => Promise<void>;
    processStreamMetadata: (meta: StreamMetadataPayload) => void;

    saveProgress: (overrideTime?: number) => void;
    togglePlayPause: () => Promise<void>;
    seek: (seconds: number, exact?: boolean) => Promise<void>;
    skip: (deltaSeconds: number) => Promise<void>;
    setVolume: (volume: number) => Promise<void>;
    setPlayerZoom: (zoom: number) => void;
}

let seekSaveTimer: ReturnType<typeof setTimeout> | null = null;
let playbackRequestId = 0;

function scheduleProgressSave(targetSec: number, save: (t?: number) => void) {
    if (seekSaveTimer) clearTimeout(seekSaveTimer);
    seekSaveTimer = setTimeout(() => save(targetSec), 200);
}

const PLAYBACK_RESET = {
    currentTime: 0,
    pendingSeekTarget: null as { target: number; expiresAt: number } | null,
    bufferedTime: 0,
    duration: 0,
    zoom: 0,
    isEnded: false,
    streamMetadata: null,
    activeSubtitleId: null,
    audioTracks: [] as AudioTrackItem[],
    activeAudioTrackId: null,
    hasAutoSelectedAudio: false,
    userHasSelectedAudioTrack: false,
    videoTracks: [] as VideoTrackItem[],
    activeVideoTrackId: null,
};

function setPlayerActiveDom(active: boolean) {
    if (typeof document === 'undefined') return;
    if (active) {
        document.body.setAttribute('data-player-active', 'true');
        document.documentElement.setAttribute('data-player-active', 'true');
    } else {
        document.body.removeAttribute('data-player-active');
        document.documentElement.removeAttribute('data-player-active');
    }
}

async function syncNativePlayerConfig(
    applySubs: (prefs: Partial<ProfilePreferences>) => Promise<void>
): Promise<Partial<ProfilePreferences>> {
    const settings = useSettingsStore.getState();
    const prefs = settings.preferences || {};
    const playerConfig: PlayerConfig = {
        hardware_decoding: settings.hardwareDecoding,
        nvidia_gpu_processing: settings.nvidiaGpuProcessing,
        surround_sound: settings.surroundSound,
        playback_buffer: settings.playbackBuffer || '256MiB',
        seek_time_seconds: 10,
        sub_size: prefs.sub_size,
        sub_color: prefs.sub_color,
        sub_outline_color: prefs.sub_outline_color,
    };
    await delulu.player
        .applyConfig(playerConfig)
        .catch((err) => console.warn('[usePlayerStore] applyConfig warning:', err));
    await applySubs(prefs);
    return prefs;
}

export const usePlayerStore = create<PlayerStoreState>((set, get) => ({
    isOpen: false,
    isVideoReady: false,
    isPlaying: false,
    isBuffering: false,
    isEnded: false,
    currentTime: 0,
    pendingSeekTarget: null,
    bufferedTime: 0,
    duration: 0,
    volume: 100,
    zoom: 0,

    mediaTitle: '',
    mediaSubtitle: '',
    mediaType: 'movie',
    tmdbId: '',
    isTrailer: false,
    originalLanguage: null,
    posterPath: null,
    backdropPath: null,
    logoUrl: null,
    releaseYear: null,

    pendingResumeTime: null,
    lastSavedTimeSec: 0,
    lastSavedTimestamp: 0,
    streamMetadata: null,

    audioTracks: [],
    activeAudioTrackId: null,
    selectedAudioLang: null,
    hasAutoSelectedAudio: false,
    userHasSelectedAudioTrack: false,

    videoTracks: [],
    activeVideoTrackId: null,

    subtitles: [],
    isResolvingSubtitles: false,
    hasFetchedSubtitles: false,
    activeSubtitleId: null,
    userHasTurnedOffSubtitles: false,
    subDelay: 0,
    subScale: 1.0,
    subPosition: 78,

    skipData: null,
    nextEpisode: null,
    dismissedSkipKeys: [],
    isNextEpisodeDismissed: false,

    dismissSkipSegment: (key: string) =>
        set((state) =>
            state.dismissedSkipKeys.includes(key)
                ? state
                : { dismissedSkipKeys: [...state.dismissedSkipKeys, key] }
        ),

    dismissNextEpisode: () => set({ isNextEpisodeDismissed: true }),

    playNextEpisode: async (markCurrentWatched: boolean) => {
        const state = get();
        const nextEp = state.nextEpisode;
        if (!nextEp || state.isTrailer || state.mediaType !== 'tv') return;

        const numId = Number(state.tmdbId);
        if (markCurrentWatched && !isNaN(numId) && numId > 0 && state.duration > 30) {
            await useWatchingStore
                .getState()
                .recordProgress({
                    tmdb_id: numId,
                    media_type: 'tv',
                    title: state.mediaTitle,
                    poster_path: state.posterPath,
                    release_year: state.releaseYear,
                    season_number: state.seasonNumber ?? null,
                    episode_number: state.episodeNumber ?? null,
                    current_time_sec: state.duration,
                    duration_sec: state.duration,
                    progress_percentage: 100.0,
                })
                .catch(() => {});
        }

        await get().playMedia({
            mediaType: 'tv',
            id: state.tmdbId,
            title: state.mediaTitle,
            posterPath: state.posterPath,
            seasonNumber: nextEp.season_number,
            episodeNumber: nextEp.episode_number,
            startTime: 0,
            preferDrawer: true,
        });
    },

    applySubtitlePreferences: async (customPrefs?: Partial<ProfilePreferences>) => {
        const prefs = customPrefs || useSettingsStore.getState().preferences || {};
        const scale = parseSubtitleSizeScale(prefs.sub_size);
        set({ subScale: scale });
        await delulu.player
            .setSubtitleStyles({
                color: prefs.sub_color,
                outlineColor: prefs.sub_outline_color,
                scale,
            })
            .catch((err) => console.warn('[usePlayerStore] setSubtitleStyles failed:', err));
    },

    autoSelectPreferredSubtitle: async (preferredLang?: string, list?: SubtitleItem[]) => {
        const autoLoad = useSettingsStore.getState().preferences?.auto_load_subtitles ?? false;
        if (!autoLoad || get().userHasTurnedOffSubtitles) return;
        const targetLang =
            preferredLang || useSettingsStore.getState().preferences?.preferred_sub_lang || 'eng';
        const matches = selectMatchingSubtitles(list || get().subtitles, targetLang);
        if (matches.length === 0) return;

        for (const track of matches) {
            try {
                set({ activeSubtitleId: track.id });
                if (track.url) {
                    await delulu.player.setSubtitle(track.url);
                }
                return;
            } catch (err) {
                console.warn(
                    `[usePlayerStore] Subtitle variant ${track.id} failed, trying next:`,
                    err
                );
            }
        }
        set({ activeSubtitleId: null });
    },

    setActiveSubtitleId: (id) => {
        set({ activeSubtitleId: id, userHasTurnedOffSubtitles: !id });
        if (id) {
            const track = get().subtitles.find((s) => s.id === id);
            if (track?.url) {
                delulu.player.setSubtitle(track.url).catch(console.warn);
            }
        } else {
            delulu.player.setSubtitle(null).catch(console.warn);
        }
    },
    setSubDelay: (seconds) => {
        set({ subDelay: seconds });
        delulu.player.setSubtitleDelay(seconds).catch(console.warn);
    },
    setSubScale: (scale) => {
        set({ subScale: scale });
        delulu.player.setSubtitleScale(scale).catch(console.warn);
    },
    setSubPosition: (pixels) => {
        set({ subPosition: pixels });
        delulu.player.setSubtitlePosition(pixels).catch(console.warn);
    },

    setAudioTrack: async (id: number) => {
        const track = get().audioTracks.find((t) => t.id === id);
        const lang = track?.lang || track?.title;
        set({
            activeAudioTrackId: id,
            hasAutoSelectedAudio: true,
            userHasSelectedAudioTrack: true,
            selectedAudioLang: lang ? normalizeLanguage(lang, lang).code : null,
        });
        await delulu.player
            .setAudioTrack(id)
            .catch((err) => console.warn('[usePlayerStore] setAudioTrack error:', err));
    },

    setVideoTrack: async (id: number) => {
        set({ activeVideoTrackId: id >= 0 ? id : null });
        await delulu.player
            .setVideoTrack(id)
            .catch((err) => console.warn('[usePlayerStore] setVideoTrack error:', err));
    },

    autoSelectPreferredAudio: (trackList?: AudioTrackItem[]) => {
        if (get().userHasSelectedAudioTrack) return;
        const tracks = trackList || get().audioTracks;
        if (!tracks || tracks.length === 0) return;

        if (tracks.length === 1) {
            set({ activeAudioTrackId: tracks[0].id, hasAutoSelectedAudio: true });
            return;
        }

        const prefs = useSettingsStore.getState().preferences;
        const targetLang = get().selectedAudioLang || prefs?.preferred_audio_lang || 'original';
        const match = selectMatchingAudioTrack(tracks, targetLang, get().originalLanguage);

        if (match) {
            set({ activeAudioTrackId: match.id, hasAutoSelectedAudio: true });
            delulu.player
                .setAudioTrack(match.id)
                .catch((err) =>
                    console.warn('[usePlayerStore] autoSelectPreferredAudio error:', err)
                );
        }
    },

    processStreamMetadata: (meta: StreamMetadataPayload) => {
        if (!meta) return;
        set({ streamMetadata: meta });

        const embedded = meta.embeddedSubtitles || (meta as any).embedded_subtitles;
        if (Array.isArray(embedded) && embedded.length > 0) {
            get().addEmbeddedSubtitles(embedded);
        }

        const rawAudio = meta.audioTracks || (meta as any).audio_tracks;
        if (Array.isArray(rawAudio) && rawAudio.length > 0) {
            set({ audioTracks: rawAudio });
            if (!get().hasAutoSelectedAudio) {
                get().autoSelectPreferredAudio(rawAudio);
            } else if (!get().activeAudioTrackId) {
                const selected = rawAudio.find((t) => t.selected);
                if (selected) {
                    set({ activeAudioTrackId: selected.id });
                }
            }
        }

        const rawVideo = meta.videoTracks || (meta as any).video_tracks;
        if (Array.isArray(rawVideo) && rawVideo.length > 0) {
            const selected = rawVideo.find((t) => t.selected);
            set({
                videoTracks: rawVideo,
                activeVideoTrackId: selected ? selected.id : get().activeVideoTrackId,
            });
        }
    },

    playMedia: async (options: PlayMediaOptions) => {
        const settings = useSettingsStore.getState();
        const autoPlaySource = settings.preferences?.auto_play_source ?? false;
        const streamStore = useStreamStore.getState();

        // Guard against duplicate concurrent resolution for the same title/episode
        if (
            streamStore.isResolvingStreams &&
            streamStore.resolvingTmdbId === String(options.id) &&
            streamStore.resolvingSeason === options.seasonNumber &&
            streamStore.resolvingEpisode === options.episodeNumber
        ) {
            if (!autoPlaySource && !streamStore.isSourcePickerOpen) {
                useStreamStore.setState({ isSourcePickerOpen: true });
            }
            return;
        }

        const reqId = ++playbackRequestId;

        // Stop any currently active playback immediately so stale `onTime` ticks and old audio
        // do not bleed into the next episode/title while metadata and streams resolve.
        const wasOpen = get().isOpen;
        if (wasOpen) {
            set({
                isVideoReady: false,
                isEnded: false,
                currentTime: 0,
                bufferedTime: 0,
                duration: 0,
                pendingResumeTime: null,
                pendingSeekTarget: null,
                nextEpisode: null,
                isNextEpisodeDismissed: false,
            });
            void delulu.player.stop().catch(() => {});
        }

        const prefs: Partial<ProfilePreferences> = settings.preferences || {};
        const initialScale = parseSubtitleSizeScale(prefs.sub_size);

        const numId = Number(options.id);
        const targetId = String(options.id);
        const hasExplicitStartTime =
            typeof options.startTime === 'number' && Number.isFinite(options.startTime);
        let resumeSec: number | null =
            hasExplicitStartTime && options.startTime! > 2 ? options.startTime! : null;

        const cwPromise =
            !hasExplicitStartTime && options.id
                ? delulu.core.playback
                      .getContinueWatchingItem(
                          options.mediaType,
                          options.id,
                          options.seasonNumber,
                          options.episodeNumber
                      )
                      .then((cw) => {
                          if (cw && cw.current_time_sec > 2 && cw.progress_percentage < 90) {
                              resumeSec = cw.current_time_sec;
                          }
                      })
                      .catch((err) =>
                          console.warn(
                              '[usePlayerStore] Failed to fetch continue watching progress:',
                              err
                          )
                      )
                : Promise.resolve();

        const metaPromise =
            !isNaN(numId) && numId > 0
                ? usePlayerMetaStore
                      .getState()
                      .fetchPlayerMeta(
                          options.mediaType,
                          numId,
                          options.seasonNumber,
                          options.episodeNumber
                      )
                : Promise.resolve(null);

        const [, meta] = await Promise.all([cwPromise, metaPromise]);
        if (reqId !== playbackRequestId) return;

        if (options.mediaType === 'tv' && !isNaN(numId) && numId > 0) {
            seedEpisodeCachesFromMeta(numId, options.seasonNumber, meta);
        }

        const stayInPlayer = Boolean(options.preferDrawer);
        if (!wasOpen && stayInPlayer && !autoPlaySource) {
            void delulu.player.stop().catch(() => {});
        }

        const mediaTitle = meta?.title || options.title || '';
        const episodeTitle = meta?.episode_name || null;
        const mediaSubtitle =
            options.mediaType === 'tv' && options.seasonNumber && options.episodeNumber
                ? episodeTitle
                    ? `S${options.seasonNumber}:E${options.episodeNumber} • ${episodeTitle}`
                    : `S${options.seasonNumber}:E${options.episodeNumber}`
                : '';

        useStreamStore.getState().beginResolution({
            mediaType: options.mediaType,
            tmdbId: targetId,
            seasonNumber: options.seasonNumber,
            episodeNumber: options.episodeNumber,
            autoPlaySource,
            preferDrawer: stayInPlayer,
            hasInitialStream: Boolean(options.initialStream),
        });

        set({
            ...PLAYBACK_RESET,
            isOpen: autoPlaySource || stayInPlayer,
            isPlaying: autoPlaySource,
            isTrailer: false,
            isVideoReady: false,
            isEnded: false,
            skipData: null,
            nextEpisode: null,
            dismissedSkipKeys: [],
            isNextEpisodeDismissed: false,
            pendingResumeTime: resumeSec,
            lastSavedTimeSec: resumeSec ?? 0,
            lastSavedTimestamp: Date.now(),
            subtitles: [],
            isResolvingSubtitles: false,
            hasFetchedSubtitles: false,
            userHasTurnedOffSubtitles: false,
            selectedAudioLang: null,
            subDelay: 0,
            subScale: initialScale,
            subPosition: 78,
            mediaTitle,
            mediaSubtitle,
            mediaType: options.mediaType,
            tmdbId: targetId,
            originalLanguage: meta?.original_language || null,
            posterPath: meta?.poster_path || options.posterPath || null,
            backdropPath: meta?.backdrop_url || null,
            logoUrl: meta?.logo_url || null,
            releaseYear: meta?.release_year || null,
            seasonNumber: options.seasonNumber,
            episodeNumber: options.episodeNumber,
        });

        if (autoPlaySource || stayInPlayer) {
            setPlayerActiveDom(true);
        }

        const stillSameTitle = () =>
            reqId === playbackRequestId &&
            get().tmdbId === targetId &&
            get().seasonNumber === options.seasonNumber &&
            get().episodeNumber === options.episodeNumber &&
            ((!autoPlaySource && !stayInPlayer) || get().isOpen);

        if (!isNaN(numId) && numId > 0) {
            void useSkipStore
                .getState()
                .fetchSkipSegments({
                    mediaType: options.mediaType,
                    tmdbId: numId,
                    season: options.seasonNumber,
                    episode: options.episodeNumber,
                })
                .then((skipData) => {
                    if (stillSameTitle()) {
                        set({ skipData });
                    }
                });

            if (
                options.mediaType === 'tv' &&
                options.seasonNumber !== undefined &&
                options.episodeNumber !== undefined
            ) {
                void resolveNextAiredEpisodeForPlayer(
                    numId,
                    options.seasonNumber,
                    options.episodeNumber
                ).then((nextEpisode) => {
                    if (stillSameTitle()) {
                        set({ nextEpisode });
                    }
                });
            }
        }

        get()
            .fetchSubtitles(
                options.mediaType,
                options.id,
                options.seasonNumber,
                options.episodeNumber
            )
            .catch((err) => console.warn('[usePlayerStore] fetchSubtitles error:', err));

        if (options.initialStream) {
            await get().openStream(options.initialStream);
            return;
        }

        try {
            const bestStream = await useStreamStore.getState().resolveStreams({
                mediaType: options.mediaType,
                id: options.id,
                seasonNumber: options.seasonNumber,
                episodeNumber: options.episodeNumber,
                prefs,
                autoPlaySource,
                preferDrawer: stayInPlayer,
                isStillActive: stillSameTitle,
            });

            if (!stillSameTitle()) return;

            if (bestStream) {
                await get().openStream(bestStream);
            }
        } catch (err: any) {
            console.error('[usePlayerStore] playMedia error:', err);
            useStreamStore.setState({ isResolvingStreams: false });
            useStreamStore
                .getState()
                .openSourcePickerWithError(
                    err?.message || 'Failed to resolve streams from addons.'
                );
        }
    },

    fetchSubtitles: async (mediaType, id, seasonNumber, episodeNumber) => {
        const targetId = String(id);
        const embeddedOnly = get().subtitles.filter((s) => s.source === 'EMBEDDED');
        set({ isResolvingSubtitles: true, subtitles: embeddedOnly });
        try {
            const onIncomingSubtitle = (sub: SubtitleItem) => {
                if (get().tmdbId !== targetId) return;
                set((state) => {
                    const exists = state.subtitles.some(
                        (s) => (s.url && s.url === sub.url) || (s.id && s.id === sub.id)
                    );
                    if (exists) return state;
                    return { subtitles: [...state.subtitles, sub] };
                });

                const prefs = useSettingsStore.getState().preferences;
                if (
                    get().isVideoReady &&
                    prefs?.auto_load_subtitles &&
                    !get().activeSubtitleId &&
                    !get().userHasTurnedOffSubtitles
                ) {
                    const norm = normalizeLanguage(sub.lang_code, sub.language);
                    const target = normalizeLanguage(prefs.preferred_sub_lang, prefs.preferred_sub_lang);
                    if (norm.code === target.code) {
                        get().setActiveSubtitleId(sub.id);
                    }
                }
            };

            const res = await delulu.core.playback.resolveSubtitles(
                mediaType,
                id,
                seasonNumber,
                episodeNumber,
                onIncomingSubtitle
            );

            if (get().tmdbId !== targetId) return;

            const finalExternal = res?.subtitles || [];
            const currentEmbedded = get().subtitles.filter((s) => s.source === 'EMBEDDED');
            const finalSubs = [
                ...currentEmbedded,
                ...finalExternal.filter(
                    (ext) =>
                        !currentEmbedded.some(
                            (emb) => emb.id === ext.id || (emb.url && emb.url === ext.url)
                        )
                ),
            ];
            set({
                subtitles: finalSubs,
                isResolvingSubtitles: false,
                hasFetchedSubtitles: true,
            });

            const prefs = useSettingsStore.getState().preferences;
            if (
                get().isVideoReady &&
                prefs?.auto_load_subtitles &&
                !get().activeSubtitleId &&
                !get().userHasTurnedOffSubtitles
            ) {
                get().autoSelectPreferredSubtitle(prefs.preferred_sub_lang, finalSubs);
            }
        } catch (err: any) {
            console.warn('[usePlayerStore] resolveSubtitles failed:', err);
            if (get().tmdbId === targetId) {
                set({ isResolvingSubtitles: false, hasFetchedSubtitles: true });
            }
        }
    },

    addEmbeddedSubtitles: (embedded: EmbeddedSubtitleTrack[]) => {
        if (!embedded || embedded.length === 0) return;
        set((state) => {
            const { list, changed } = mergeEmbeddedSubtitles(state.subtitles, embedded);
            if (!changed) return state;

            const prefs = useSettingsStore.getState().preferences;
            if (
                prefs?.auto_load_subtitles &&
                !state.activeSubtitleId &&
                !state.userHasTurnedOffSubtitles
            ) {
                setTimeout(() => {
                    get().autoSelectPreferredSubtitle(prefs.preferred_sub_lang, list);
                }, 0);
            }
            return { subtitles: list };
        });
    },

    playTrailer: async (options) => {
        const reqId = ++playbackRequestId;
        set({
            isOpen: true,
            isTrailer: true,
            isVideoReady: false,
            isPlaying: true,
            mediaTitle: options.title,
            mediaSubtitle: '',
            mediaType: 'movie',
            tmdbId: '',
            posterPath: options.posterPath || null,
            backdropPath: options.backdropPath || null,
            logoUrl: options.logoUrl || null,
            releaseYear: null,
            currentTime: 0,
            bufferedTime: 0,
            duration: 0,
            zoom: 0,
        });

        setPlayerActiveDom(true);
        syncNativePlayerConfig(get().applySubtitlePreferences).catch(console.warn);

        let finalUrl = options.trailerUrl || '';
        if (!finalUrl && options.fetchUrl) {
            try {
                finalUrl = (await options.fetchUrl()) || '';
            } catch (err) {
                console.error('[usePlayerStore] fetchUrl failed:', err);
            }
        }

        if (!finalUrl) {
            if (reqId !== playbackRequestId || !get().isOpen || !get().isTrailer) return;
            console.warn('[usePlayerStore] No trailer stream URL found');
            await get().closePlayer();
            showToast('No playable trailer found.', { variant: 'error' });
            return;
        }

        if (reqId !== playbackRequestId || !get().isOpen || !get().isTrailer) return;

        useStreamStore.getState().setTrailerStream(options.title, finalUrl);
        set({ zoom: 0 });

        try {
            await delulu.player.load(finalUrl, `${options.title} - Trailer`);
        } catch (err: any) {
            console.error('[usePlayerStore] playTrailer error:', err);
        }
    },

    openStream: async (
        stream: StreamItem,
        options?: { isFallback?: boolean; preserveTime?: boolean }
    ) => {
        const { mediaTitle, mediaSubtitle, mediaType, tmdbId, seasonNumber, episodeNumber } = get();

        const prefs = options?.isFallback
            ? useSettingsStore.getState().preferences || {}
            : await syncNativePlayerConfig(get().applySubtitlePreferences);

        const finalUrl = stream.url || stream.playback_url || '';

        if (!finalUrl) {
            useStreamStore
                .getState()
                .setResolutionError('Selected stream has no playable URL.');
            return;
        }

        const currentSubs = get().subtitles;
        const resumeSec =
            (options?.preserveTime || options?.isFallback) && get().currentTime > 2
                ? get().currentTime
                : get().pendingResumeTime;

        useStreamStore.getState().setCurrentStream(stream);
        set({
            ...PLAYBACK_RESET,
            isOpen: true,
            isTrailer: false,
            isVideoReady: false,
            isPlaying: true,
            pendingResumeTime: resumeSec,
            subtitles: currentSubs,
        });

        setPlayerActiveDom(true);

        const fullTitle = mediaSubtitle ? `${mediaTitle} - ${mediaSubtitle}` : mediaTitle;
        const autoPlaySource = prefs.auto_play_source ?? false;
        const { posterPath, releaseYear } = get();
        const episodeName =
            mediaType === 'tv' && mediaSubtitle?.includes(' • ')
                ? mediaSubtitle.split(' • ').slice(1).join(' • ')
                : null;

        try {
            await delulu.player.load(finalUrl, fullTitle);
        } catch (err: any) {
            console.error('[usePlayerStore] player.load error:', err);
            if (autoPlaySource) {
                void get().handleStreamFailure(stream, `Player error: ${err?.message || err}`);
                return;
            }
            useStreamStore
                .getState()
                .setResolutionError(`Player error: ${err?.message || err}`);
            return;
        }

        void delulu.player
            .setPresenceMedia({
                title: mediaTitle,
                mediaType: mediaType ?? undefined,
                seasonNumber: seasonNumber ?? null,
                episodeNumber: episodeNumber ?? null,
                episodeName,
                posterUrl: posterPath,
                releaseYear,
            })
            .catch(() => {});

        if (prefs.auto_load_subtitles && currentSubs.length > 0) {
            get().autoSelectPreferredSubtitle(prefs.preferred_sub_lang, currentSubs);
        } else if (!prefs.auto_load_subtitles) {
            delulu.player.setSubtitle(null).catch(() => {});
        }

        if (
            currentSubs.length === 0 &&
            !get().hasFetchedSubtitles &&
            !get().isResolvingSubtitles &&
            tmdbId
        ) {
            get().fetchSubtitles(mediaType, tmdbId, seasonNumber, episodeNumber).catch(console.warn);
        }
    },

    closePlayer: async () => {
        delulu.player.pause().catch(() => {});

        delulu.window
            .isFullscreen()
            .then((isFs) => {
                if (isFs) delulu.window.toggleFullscreen().catch(() => {});
            })
            .catch(() => {
                try {
                    const appWindow = getCurrentWindow();
                    appWindow
                        .isFullscreen()
                        .then((isFs) => {
                            if (isFs) appWindow.setFullscreen(false).catch(() => {});
                        })
                        .catch(() => {});
                } catch {}
            });
        if (typeof document !== 'undefined' && document.fullscreenElement) {
            document.exitFullscreen().catch(() => {});
        }

        if (seekSaveTimer) {
            clearTimeout(seekSaveTimer);
            seekSaveTimer = null;
        }

        get().saveProgress();
        setPlayerActiveDom(false);
        delulu.player.setSubtitle(null).catch(() => {});
        useStreamStore.getState().resetStreams();

        set({
            ...PLAYBACK_RESET,
            isOpen: false,
            isTrailer: false,
            isVideoReady: false,
            isPlaying: false,
            isBuffering: false,
            isEnded: false,
            skipData: null,
            nextEpisode: null,
            dismissedSkipKeys: [],
            isNextEpisodeDismissed: false,
            volume: 100,
            selectedAudioLang: null,
            originalLanguage: null,
            logoUrl: null,
            releaseYear: null,
            userHasTurnedOffSubtitles: false,
            subDelay: 0,
            subScale: 1.0,
            subPosition: 78,
        });

        await new Promise((resolve) => setTimeout(resolve, 100));
        if (!get().isOpen) {
            await delulu.player
                .stop()
                .catch((err) => console.warn('[usePlayerStore] player.stop failed:', err));
        }
    },

    handleStreamFailure: async (failedStream: StreamItem, reason?: string) => {
        const settings = useSettingsStore.getState();
        const autoPlaySource = settings.preferences?.auto_play_source ?? false;
        const streamStore = useStreamStore.getState();

        if (!streamStore.markStreamFailed(failedStream)) return;

        if (!autoPlaySource) {
            if (streamStore.preferDrawer) {
                useStreamStore.setState({
                    isDrawerOpen: true,
                    resolutionError:
                        reason || 'Selected stream could not be loaded. Please choose another source.',
                });
                return;
            }
            await get().closePlayer();
            useStreamStore
                .getState()
                .openSourcePickerWithError(
                    reason || 'Selected stream could not be loaded. Please choose another source.'
                );
            return;
        }

        const nextCandidate = useStreamStore
            .getState()
            .prepareNextFallback(failedStream, settings.preferences || {});
        if (nextCandidate) {
            await get().openStream(nextCandidate, { isFallback: true });
        }
    },

    saveProgress: (overrideTime?: number) => {
        const state = get();
        if (state.isTrailer) return;
        const numId = Number(state.tmdbId);
        if (isNaN(numId) || numId <= 0) return;

        const curTime = overrideTime !== undefined ? overrideTime : state.currentTime;
        const dur = state.duration;

        if (curTime > 10 && dur > 30) {
            set({ lastSavedTimestamp: Date.now(), lastSavedTimeSec: curTime });
            useWatchingStore
                .getState()
                .recordProgress({
                    tmdb_id: numId,
                    media_type: state.mediaType,
                    title: state.mediaTitle,
                    poster_path: state.posterPath,
                    release_year: state.releaseYear,
                    season_number: state.seasonNumber ?? null,
                    episode_number: state.episodeNumber ?? null,
                    current_time_sec: curTime,
                    duration_sec: dur,
                })
                .catch(() => {});
        }
    },

    togglePlayPause: async () => {
        await delulu.player.togglePause().catch(console.error);
    },

    seek: async (seconds: number, exact: boolean = true) => {
        set({
            currentTime: seconds,
            isEnded: false,
            pendingSeekTarget: { target: seconds, expiresAt: Date.now() + 1000 },
        });
        await delulu.player.seek(seconds, exact).catch(console.error);
        scheduleProgressSave(seconds, get().saveProgress);
    },

    skip: async (deltaSeconds: number) => {
        const { currentTime, duration } = get();
        const target = Math.max(0, Math.min(currentTime + deltaSeconds, duration || Infinity));
        set({
            currentTime: target,
            pendingSeekTarget: { target, expiresAt: Date.now() + 1000 },
        });
        await delulu.player.seekRelative(deltaSeconds).catch(console.error);
        scheduleProgressSave(target, get().saveProgress);
    },

    setVolume: async (volume: number) => {
        const clamped = Math.max(0, Math.min(150, volume));
        set({ volume: clamped });
        await delulu.player.setVolume(clamped).catch(console.error);
    },

    setPlayerZoom: (zoom: number) => {
        set({ zoom });
        delulu.player.setZoom(zoom).catch(console.error);
    },
}));
