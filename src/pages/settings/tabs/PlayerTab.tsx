import React, { useState } from 'react';
import { Subtitles, Volume2, Gamepad2, Play, Cpu } from 'lucide-react';
import { ToggleSwitch } from '../common/ToggleSwitch';
import { CustomSelect } from '../common/CustomSelect';
import { ColorPickerModal } from '../color_picker';
import {
    PREFERRED_SUB_LANGUAGES,
    PREFERRED_AUDIO_LANGUAGES,
    langCodeToName,
    langNameToCode,
} from '../../../utils/languages';
import { useSettingsStore } from '../../../store/useSettingsStore';
import './PlayerTab.css';

const SUBTITLE_SIZES = ['50%', '75%', '100%', '125%', '150%', '175%', '200%'];

const SEEK_TIMES = [
    '3 seconds',
    '5 seconds',
    '10 seconds',
    '15 seconds',
    '30 seconds',
    '60 seconds',
];

const SHIFT_SEEK_TIMES = [
    '1 second',
    '2 seconds',
    '3 seconds',
    '5 seconds',
    '10 seconds',
    '15 seconds',
];

export const PlayerTab: React.FC = () => {
    const preferences = useSettingsStore((s) => s.preferences);
    const updateProfilePreference = useSettingsStore((s) => s.updateProfilePreference);

    // Client / Device settings
    const seekTime = useSettingsStore((s) => s.seekTime);
    const shiftSeekTime = useSettingsStore((s) => s.shiftSeekTime);
    const pauseWhenMinimized = useSettingsStore((s) => s.pauseWhenMinimized);
    const surroundSound = useSettingsStore((s) => s.surroundSound);
    const hardwareDecoding = useSettingsStore((s) => s.hardwareDecoding);
    const nvidiaGpuProcessing = useSettingsStore((s) => s.nvidiaGpuProcessing);
    const setClientSetting = useSettingsStore((s) => s.setClientSetting);

    // Mapped Profile Preferences
    const autoLoadSubtitles = preferences.auto_load_subtitles;
    const preferredSubLang = langCodeToName(preferences.preferred_sub_lang, 'English');
    const subSize = preferences.sub_size || '100%';
    const subColor = preferences.sub_color || '#ffffff';
    const subOutlineColor = preferences.sub_outline_color || 'transparent';

    const preferredAudioLang = langCodeToName(preferences.preferred_audio_lang, 'Original');
    const autoPlayNext = preferences.autoplay_next_episode;
    const prefetchNextEpisode = preferences.prefetch_next_episode;
    const nextEpisodeToast = preferences.next_episode_toast;

    const [activeColorPicker, setActiveColorPicker] = useState<'subColor' | 'subOutlineColor' | null>(null);

    const handleAutoLoadSubtitlesChange = (checked: boolean) => {
        void updateProfilePreference('auto_load_subtitles', checked);
    };

    const handlePreferredSubLangChange = (displayLang: string) => {
        void updateProfilePreference('preferred_sub_lang', langNameToCode(displayLang));
    };

    const handleSubSizeChange = (size: string) => {
        void updateProfilePreference('sub_size', size);
    };

    const handlePreferredAudioLangChange = (displayLang: string) => {
        void updateProfilePreference('preferred_audio_lang', langNameToCode(displayLang));
    };

    const handleSurroundSoundChange = (checked: boolean) => {
        setClientSetting('surroundSound', checked);
    };

    const handleSeekTimeChange = (time: string) => {
        setClientSetting('seekTime', time);
    };

    const handleShiftSeekTimeChange = (time: string) => {
        setClientSetting('shiftSeekTime', time);
    };

    const handlePauseWhenMinimizedChange = (checked: boolean) => {
        setClientSetting('pauseWhenMinimized', checked);
    };

    const handleAutoPlayNextChange = (checked: boolean) => {
        void updateProfilePreference('autoplay_next_episode', checked);
    };

    const handlePrefetchNextEpisodeChange = (checked: boolean) => {
        void updateProfilePreference('prefetch_next_episode', checked);
    };

    const handleNextEpisodeToastChange = (checked: boolean) => {
        void updateProfilePreference('next_episode_toast', checked);
    };

    const handleHardwareDecodingChange = (checked: boolean) => {
        setClientSetting('hardwareDecoding', checked);
    };

    const handleNvidiaGpuProcessingChange = (checked: boolean) => {
        setClientSetting('nvidiaGpuProcessing', checked);
    };

    return (
        <div className="player-tab-content">
            <h2 className="player-section-title">Player</h2>

            {/* 1. Subtitles */}
            <div className="player-group">
                <div className="player-group-header">
                    <span className="player-group-icon" aria-hidden="true">
                        <Subtitles size={20} strokeWidth={1.8} />
                    </span>
                    <h3 className="player-group-title">Subtitles</h3>
                </div>

                <div className="player-settings-list">
                    {/* Auto-load subtitles */}
                    <div className="player-setting-row">
                        <span className="player-setting-label">Auto-load subtitles</span>
                        <div className="player-setting-control">
                            <ToggleSwitch
                                checked={autoLoadSubtitles}
                                onChange={handleAutoLoadSubtitlesChange}
                                ariaLabel="Auto-load subtitles"
                            />
                        </div>
                    </div>

                    {/* Preferred Subtitle Language */}
                    <div className="player-setting-row">
                        <span className="player-setting-label">Preferred Subtitle Language</span>
                        <div className="player-setting-control">
                            <CustomSelect
                                options={PREFERRED_SUB_LANGUAGES}
                                value={preferredSubLang}
                                onChange={handlePreferredSubLangChange}
                                searchable
                                searchPlaceholder="Search language..."
                                ariaLabel="Preferred Subtitle Language"
                            />
                        </div>
                    </div>

                    {/* Subtitles Size */}
                    <div className="player-setting-row">
                        <span className="player-setting-label">Subtitles size</span>
                        <div className="player-setting-control">
                            <CustomSelect
                                options={SUBTITLE_SIZES}
                                value={subSize}
                                onChange={handleSubSizeChange}
                                ariaLabel="Subtitles size"
                            />
                        </div>
                    </div>

                    {/* Subtitles color */}
                    <div className="player-setting-row">
                        <span className="player-setting-label">Subtitles color</span>
                        <div className="player-setting-control">
                            <button
                                type="button"
                                className="player-color-pill white"
                                style={{ backgroundColor: subColor }}
                                onClick={() => setActiveColorPicker('subColor')}
                                aria-label={`Subtitles color: ${subColor}. Click to choose color`}
                                title="Click to choose color"
                            />
                        </div>
                    </div>

                    {/* Subtitles outline color with visible thin white border when transparent */}
                    <div className="player-setting-row">
                        <span className="player-setting-label">Subtitles outline color</span>
                        <div className="player-setting-control">
                            <button
                                type="button"
                                className={`player-color-pill ${subOutlineColor === 'transparent' ? 'transparent' : 'black'}`}
                                style={subOutlineColor !== 'transparent' ? { backgroundColor: subOutlineColor, border: '1px solid rgba(255, 255, 255, 0.45)' } : undefined}
                                onClick={() => setActiveColorPicker('subOutlineColor')}
                                aria-label={`Subtitles outline color: ${subOutlineColor}. Click to choose color`}
                                title="Click to choose color"
                            >
                                {subOutlineColor === 'transparent' && <span>Transparent</span>}
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            <div className="player-divider" />

            {/* 2. Audio */}
            <div className="player-group">
                <div className="player-group-header">
                    <span className="player-group-icon" aria-hidden="true">
                        <Volume2 size={20} strokeWidth={1.8} />
                    </span>
                    <h3 className="player-group-title">Audio</h3>
                </div>

                <div className="player-settings-list">
                    {/* Preferred Audio Language */}
                    <div className="player-setting-row">
                        <span className="player-setting-label">Preferred Audio Language</span>
                        <div className="player-setting-control">
                            <CustomSelect
                                options={PREFERRED_AUDIO_LANGUAGES}
                                value={preferredAudioLang}
                                onChange={handlePreferredAudioLangChange}
                                searchable
                                searchPlaceholder="Search language..."
                                ariaLabel="Preferred Audio Language"
                            />
                        </div>
                    </div>

                    {/* Surround sound */}
                    <div className="player-setting-row">
                        <span className="player-setting-label">Surround sound</span>
                        <div className="player-setting-control">
                            <ToggleSwitch
                                checked={surroundSound}
                                onChange={handleSurroundSoundChange}
                                ariaLabel="Surround sound"
                            />
                        </div>
                    </div>
                </div>
            </div>

            <div className="player-divider" />

            {/* 3. Controls */}
            <div className="player-group">
                <div className="player-group-header">
                    <span className="player-group-icon" aria-hidden="true">
                        <Gamepad2 size={20} strokeWidth={1.8} />
                    </span>
                    <h3 className="player-group-title">Controls</h3>
                </div>

                <div className="player-settings-list">
                    {/* Arrow keys seek time */}
                    <div className="player-setting-row">
                        <span className="player-setting-label">Arrow keys seek time</span>
                        <div className="player-setting-control">
                            <CustomSelect
                                options={SEEK_TIMES}
                                value={seekTime}
                                onChange={handleSeekTimeChange}
                                ariaLabel="Arrow keys seek time"
                            />
                        </div>
                    </div>

                    {/* Arrow keys seek time when Shift key is held */}
                    <div className="player-setting-row">
                        <span className="player-setting-label">Arrow keys seek time when Shift key is held</span>
                        <div className="player-setting-control">
                            <CustomSelect
                                options={SHIFT_SEEK_TIMES}
                                value={shiftSeekTime}
                                onChange={handleShiftSeekTimeChange}
                                ariaLabel="Arrow keys seek time when Shift key is held"
                            />
                        </div>
                    </div>

                    {/* Pause playback when minimized */}
                    <div className="player-setting-row">
                        <span className="player-setting-label">Pause playback when minimized</span>
                        <div className="player-setting-control">
                            <ToggleSwitch
                                checked={pauseWhenMinimized}
                                onChange={handlePauseWhenMinimizedChange}
                                ariaLabel="Pause playback when minimized"
                            />
                        </div>
                    </div>
                </div>
            </div>

            <div className="player-divider" />

            {/* 4. Autoplay & Next Episode */}
            <div className="player-group">
                <div className="player-group-header">
                    <span className="player-group-icon" aria-hidden="true">
                        <Play size={18} strokeWidth={1.8} fill="currentColor" />
                    </span>
                    <h3 className="player-group-title">Autoplay & Next Episode</h3>
                </div>

                <div className="player-settings-list">
                    {/* Autoplay Next Episode */}
                    <div className="player-setting-row">
                        <div className="player-setting-info">
                            <span className="player-setting-label">Autoplay Next Episode</span>
                            <span className="player-setting-subtext">
                                Automatically start the next episode when current finishes
                            </span>
                        </div>
                        <div className="player-setting-control">
                            <ToggleSwitch
                                checked={autoPlayNext}
                                onChange={handleAutoPlayNextChange}
                                ariaLabel="Autoplay Next Episode"
                            />
                        </div>
                    </div>

                    {/* Prefetch Next Episode */}
                    <div className="player-setting-row">
                        <div className="player-setting-info">
                            <span className="player-setting-label">Prefetch next episode</span>
                            <span className="player-setting-subtext">
                                Preload stream data in background for zero buffering transition
                            </span>
                        </div>
                        <div className="player-setting-control">
                            <ToggleSwitch
                                checked={prefetchNextEpisode}
                                onChange={handlePrefetchNextEpisodeChange}
                                ariaLabel="Prefetch next episode"
                            />
                        </div>
                    </div>

                    {/* Next Episode Toast */}
                    <div className="player-setting-row">
                        <div className="player-setting-info">
                            <span className="player-setting-label">Next episode countdown toast</span>
                            <span className="player-setting-subtext">
                                Display on-screen prompt countdown before starting next video
                            </span>
                        </div>
                        <div className="player-setting-control">
                            <ToggleSwitch
                                checked={nextEpisodeToast}
                                onChange={handleNextEpisodeToastChange}
                                ariaLabel="Next episode countdown toast"
                            />
                        </div>
                    </div>
                </div>
            </div>

            <div className="player-divider" />

            {/* 5. Advanced (Equipped with high-tech CPU/Chip icon instead of sunglasses) */}
            <div className="player-group">
                <div className="player-group-header">
                    <span className="player-group-icon" aria-hidden="true">
                        <Cpu size={20} strokeWidth={1.8} />
                    </span>
                    <h3 className="player-group-title">Advanced</h3>
                </div>

                <div className="player-settings-list">
                    {/* Hardware-accelerated decoding */}
                    <div className="player-setting-row">
                        <span className="player-setting-label">Hardware-accelerated decoding</span>
                        <div className="player-setting-control">
                            <ToggleSwitch
                                checked={hardwareDecoding}
                                onChange={handleHardwareDecodingChange}
                                ariaLabel="Hardware-accelerated decoding"
                            />
                        </div>
                    </div>

                    {/* Nvidia GPU Video Processing */}
                    <div className="player-setting-row">
                        <span className="player-setting-label">Nvidia GPU Video Processing</span>
                        <div className="player-setting-control">
                            <ToggleSwitch
                                checked={nvidiaGpuProcessing}
                                onChange={handleNvidiaGpuProcessingChange}
                                ariaLabel="Nvidia GPU Video Processing"
                            />
                        </div>
                    </div>
                </div>
            </div>

            {/* Subtitles Color Picker Modal */}
            <ColorPickerModal
                isOpen={activeColorPicker !== null}
                initialColor={activeColorPicker === 'subColor' ? subColor : subOutlineColor}
                onClose={() => setActiveColorPicker(null)}
                onSelect={(newColor) => {
                    const isTransparent =
                        newColor === 'rgba(0, 0, 0, 0)' ||
                        newColor.endsWith(', 0)') ||
                        newColor === 'transparent';
                    const cleanColor = isTransparent ? 'transparent' : newColor;
                    if (activeColorPicker === 'subColor') {
                        void updateProfilePreference('sub_color', newColor);
                    } else if (activeColorPicker === 'subOutlineColor') {
                        void updateProfilePreference('sub_outline_color', cleanColor);
                    }
                    setActiveColorPicker(null);
                }}
            />
        </div>
    );
};
