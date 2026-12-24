import { delulu } from '@delulu/shell';
import { useWatchingStore } from '../useWatchingStore';
import { usePlayerStore } from '../usePlayerStore';
import { useSettingsStore } from '../useSettingsStore';
import { useStreamStore } from '../useStreamStore';

let hasInitializedPlayerEvents = false;

function fetchAndProcessMetadata() {
    delulu.player
        .getMetadata()
        .then((meta) => {
            if (
                meta &&
                ((meta as any).videoW ||
                    meta.video_w ||
                    (meta as any).videoCodec ||
                    meta.video_codec)
            ) {
                usePlayerStore.getState().processStreamMetadata(meta);
            }
        })
        .catch(() => {});
}

/**
 * Initialize singleton native MPV event listeners, window close progress guard,
 * and live SettingsStore subscriptions. Safe across React StrictMode remounts.
 */
export function initPlayerEventListeners(): void {
    if (hasInitializedPlayerEvents) return;
    hasInitializedPlayerEvents = true;

    delulu.player
        .onVideoReady((payload) => {
            const state = usePlayerStore.getState();
            if (!state.isOpen) return;

            usePlayerStore.setState({ isVideoReady: payload.ready });
            if (!payload.ready) return;

            useStreamStore.getState().clearFallbackIndicator();

            const resumeTime = usePlayerStore.getState().pendingResumeTime;
            if (resumeTime !== null) {
                if (resumeTime > 2) {
                    delulu.player.seek(resumeTime).catch(console.warn);
                }
                usePlayerStore.setState({ pendingResumeTime: null });
            }

            const prefs = useSettingsStore.getState().preferences;
            const latest = usePlayerStore.getState();
            if (
                prefs?.auto_load_subtitles &&
                !latest.activeSubtitleId &&
                !latest.userHasTurnedOffSubtitles
            ) {
                latest.autoSelectPreferredSubtitle(prefs.preferred_sub_lang);
            }

            fetchAndProcessMetadata();
        })
        .catch(console.error);

    delulu.player
        .onTime((payload) => {
            const state = usePlayerStore.getState();
            if (!state.isOpen || !state.isVideoReady) return;

            const hasMeta =
                state.streamMetadata &&
                ((state.streamMetadata as any).videoW || state.streamMetadata.video_w);
            if (!hasMeta && state.isVideoReady) {
                fetchAndProcessMetadata();
            }

            const curTime = payload.position;
            const dur =
                payload.duration > 0 ? payload.duration : state.isVideoReady ? state.duration : 0;
            const guard = state.pendingSeekTarget;
            const isStalePreSeekPos =
                guard !== null &&
                Date.now() < guard.expiresAt &&
                Math.abs(curTime - guard.target) > 1.5;

            usePlayerStore.setState({
                currentTime: isStalePreSeekPos ? state.currentTime : curTime,
                pendingSeekTarget: isStalePreSeekPos ? guard : null,
                duration: dur,
                bufferedTime: isStalePreSeekPos
                    ? state.bufferedTime
                    : payload.buffered !== undefined
                      ? payload.buffered
                      : payload.position,
            });

            // Throttled heartbeat: save progress every 30 seconds
            if (
                state.isPlaying &&
                !state.isTrailer &&
                curTime > 10 &&
                dur > 30 &&
                Date.now() - state.lastSavedTimestamp >= 30000 &&
                Math.abs(curTime - state.lastSavedTimeSec) >= 5
            ) {
                usePlayerStore.getState().saveProgress(curTime);
            }
        })
        .catch(console.error);

    delulu.player
        .onState((payload) => {
            if (!usePlayerStore.getState().isOpen) return;
            usePlayerStore.setState({
                isPlaying: payload.is_playing,
                isBuffering: payload.is_buffering,
                volume: payload.volume,
            });
        })
        .catch(console.error);

    delulu.player
        .onEnded((payload) => {
            const state = usePlayerStore.getState();
            if (!state.isOpen) return;

            const reason = (payload?.reason || '').trim().toLowerCase();
            // Intentional stop / loadfile-replace / redirect / quit must never trigger EOF completion.
            if (
                reason === 'stop' ||
                reason === 'quit' ||
                reason === 'redirect' ||
                reason === '2' ||
                reason === '3' ||
                reason === '5'
            ) {
                return;
            }

            const isError = reason.includes('error') || reason.includes('-13');

            if (isError) {
                const curStream = useStreamStore.getState().currentStream;
                if ((!state.isVideoReady || state.currentTime < 10) && curStream) {
                    void state.handleStreamFailure(curStream, payload.reason);
                    return;
                }

                state.closePlayer().then(() => {
                    useStreamStore
                        .getState()
                        .openSourcePickerWithError('Playback ended unexpectedly.');
                });
                return;
            }

            // Normal completion: progress = 100% evicts from continue watching shelf
            const numId = Number(state.tmdbId);
            if (!state.isTrailer && !isNaN(numId) && numId > 0 && state.duration > 0) {
                useWatchingStore
                    .getState()
                    .recordProgress({
                        tmdb_id: numId,
                        media_type: state.mediaType,
                        season_number: state.seasonNumber ?? null,
                        episode_number: state.episodeNumber ?? null,
                        current_time_sec: state.duration,
                        duration_sec: state.duration,
                        progress_percentage: 100.0,
                    })
                    .catch(() => {});
            }

            usePlayerStore.setState({ isPlaying: false, isEnded: true });
        })
        .catch(console.error);

    delulu.player
        .onMetadata((meta) => {
            if (!usePlayerStore.getState().isOpen) return;
            usePlayerStore.getState().processStreamMetadata(meta);
        })
        .catch(console.error);

    if (typeof window !== 'undefined') {
        window.addEventListener('beforeunload', () => {
            usePlayerStore.getState().saveProgress();
        });
    }

    useSettingsStore.subscribe((state, prevState) => {
        const curPrefs = state?.preferences;
        const prevPrefs = prevState?.preferences;
        if (!curPrefs || !prevPrefs) return;

        const playerState = usePlayerStore.getState();

        if (
            curPrefs.sub_size !== prevPrefs.sub_size ||
            curPrefs.sub_color !== prevPrefs.sub_color ||
            curPrefs.sub_outline_color !== prevPrefs.sub_outline_color
        ) {
            playerState.applySubtitlePreferences(curPrefs).catch(console.warn);
        }

        if (
            curPrefs.auto_load_subtitles !== prevPrefs.auto_load_subtitles ||
            (curPrefs.preferred_sub_lang !== prevPrefs.preferred_sub_lang &&
                curPrefs.auto_load_subtitles)
        ) {
            if (curPrefs.auto_load_subtitles) {
                usePlayerStore.setState({ userHasTurnedOffSubtitles: false });
                usePlayerStore.getState().autoSelectPreferredSubtitle(curPrefs.preferred_sub_lang);
            } else {
                playerState.setActiveSubtitleId(null);
            }
        }

        if (
            curPrefs.preferred_audio_lang !== prevPrefs.preferred_audio_lang &&
            playerState.isOpen &&
            playerState.audioTracks.length > 0
        ) {
            playerState.autoSelectPreferredAudio();
        }
    });
}
