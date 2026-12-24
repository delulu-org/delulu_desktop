import React, { useState, useRef } from 'react';
import { Minus, Plus } from 'lucide-react';
import {
    useSettingsStore,
    applyEpisodeCardCssVariables,
    applyDisplayFontCssVariable,
    type InterfaceZoom,
    type DisplayFont,
} from '../../../store/useSettingsStore';
import { ColorPickerModal } from '../color_picker';
import './InterfaceTab.css';

const MIN_ZOOM = 70;
const MAX_ZOOM = 160;
const ZOOM_STEP = 5;

export const InterfaceTab: React.FC = () => {
    const uiMode = useSettingsStore((state) => state.uiMode);
    const updateUiMode = useSettingsStore((state) => state.setUiMode);
    const themeMode = useSettingsStore((state) => state.themeMode || 'midnight');
    const updateThemeMode = useSettingsStore((state) => state.setThemeMode);
    const episodeCardBgType = useSettingsStore((state) => state.episodeCardBgType || 'glass');
    const episodeCardBgColor = useSettingsStore((state) => state.episodeCardBgColor || '#121212');
    const updateEpisodeCardBg = useSettingsStore((state) => state.setEpisodeCardBg);
    const displayFont = useSettingsStore((state) => state.displayFont || 'sans');
    const setClientSetting = useSettingsStore((state) => state.setClientSetting);
    const interfaceZoom = useSettingsStore((state) => (state.interfaceZoom ?? 100) as InterfaceZoom);
    const updateInterfaceZoom = useSettingsStore((state) => state.setInterfaceZoom);



    const handleZoomOut = () => {

        updateInterfaceZoom(Math.max(MIN_ZOOM, interfaceZoom - ZOOM_STEP));

    };



    const handleZoomIn = () => {

        updateInterfaceZoom(Math.min(MAX_ZOOM, interfaceZoom + ZOOM_STEP));

    };



    const handleResetZoom = () => {

        updateInterfaceZoom(100);

    };



    const [isColorPickerOpen, setIsColorPickerOpen] = useState(false);

    // Tracks whether the modal was closed via "Select" (not cancel/ESC/overlay).

    // Prevents the onClose revert from running when closing after a successful commit.

    const didSelectRef = useRef(false);



    return (

        <div className="interface-tab-content">

            <h2 className="interface-section-title">Interface</h2>



            <div className="interface-settings-list">

                {/* 0. Display Font */}

                <div className="interface-setting-row">
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <span className="interface-setting-label">Display font</span>
                        <span style={{ fontSize: '0.78rem', color: 'rgba(255, 255, 255, 0.48)' }}>
                            Changes decorative headings across Home, Browse, Search, and Details
                        </span>
                    </div>
                    <div className="interface-pill-selector">
                        <button
                            type="button"
                            className={`interface-pill-btn ${displayFont === 'sans' ? 'active' : ''}`}
                            onClick={() => {
                                setClientSetting('displayFont', 'sans' as DisplayFont);
                                applyDisplayFontCssVariable('sans');
                            }}
                        >
                            Clean Sans
                        </button>
                        <button
                            type="button"
                            className={`interface-pill-btn ${displayFont === 'editorial' ? 'active' : ''}`}
                            onClick={() => {
                                setClientSetting('displayFont', 'editorial' as DisplayFont);
                                applyDisplayFontCssVariable('editorial');
                            }}
                        >
                            Editorial
                        </button>
                    </div>
                </div>

                {/* 1. Navigation Alignment (Top aligned vs Left aligned) */}

                <div className="interface-setting-row">

                    <span className="interface-setting-label">Navigation alignment</span>

                    <div className="interface-pill-selector">

                        <button

                            type="button"

                            className={`interface-pill-btn ${uiMode === 'left-aligned' ? 'active' : ''}`}

                            onClick={() => updateUiMode('left-aligned')}

                        >

                            Left aligned

                        </button>

                        <button

                            type="button"

                            className={`interface-pill-btn ${uiMode === 'top-aligned' ? 'active' : ''}`}

                            onClick={() => updateUiMode('top-aligned')}

                        >

                            Top aligned

                        </button>

                    </div>

                </div>



                {/* 2. Theme (Midnight Black vs OLED Black) */}

                <div className="interface-setting-row">

                    <span className="interface-setting-label">Theme</span>

                    <div className="interface-pill-selector">

                        <button

                            type="button"

                            className={`interface-pill-btn ${themeMode === 'midnight' ? 'active' : ''}`}

                            onClick={() => updateThemeMode('midnight')}

                        >

                            Midnight Black

                        </button>

                        <button

                            type="button"

                            className={`interface-pill-btn ${themeMode === 'oled' || themeMode === 'pitch' ? 'active' : ''}`}

                            onClick={() => updateThemeMode('oled')}

                        >

                            OLED Black

                        </button>

                    </div>

                </div>



                {/* 2. Episode Card Design (Glassmorphism vs Solid) */}

                <div className="interface-setting-row">

                    <span className="interface-setting-label">Episode card design</span>

                    <div className="interface-pill-selector">

                        <button

                            type="button"

                            className={`interface-pill-btn ${episodeCardBgType === 'glass' ? 'active' : ''}`}

                            onClick={() => updateEpisodeCardBg('glass')}

                        >

                            Glassmorphism

                        </button>

                        <button

                            type="button"

                            className={`interface-pill-btn ${episodeCardBgType === 'solid' ? 'active' : ''}`}

                            onClick={() => {

                                const validColor =

                                    episodeCardBgColor && !episodeCardBgColor.startsWith('rgba(255, 255, 255')

                                        ? episodeCardBgColor

                                        : '#181824';

                                updateEpisodeCardBg('solid', validColor);

                            }}

                        >

                            Solid

                        </button>

                    </div>

                </div>



                {/* 3. Conditional: Episode Card Background Color (When Solid is selected) */}

                {episodeCardBgType === 'solid' && (

                    <div className="interface-setting-row interface-setting-row-sub anim-slide-down">

                        <span className="interface-setting-label">Episode card background color</span>

                        <button

                            type="button"

                            className="interface-color-pill-btn"

                            style={{ backgroundColor: episodeCardBgColor }}

                            onClick={() => setIsColorPickerOpen(true)}

                            aria-label={`Episode card background color: ${episodeCardBgColor}. Click to choose color`}

                            title="Click to choose color"

                        />

                    </div>

                )}



                {/* 4. Interface Zoom (Clean Stepper) */}

                <div className="interface-setting-row">

                    <span className="interface-setting-label">Interface zoom</span>

                    <div className="interface-stepper">

                        <button

                            type="button"

                            className="interface-stepper-btn"

                            onClick={handleZoomOut}

                            disabled={interfaceZoom <= MIN_ZOOM}

                            aria-label="Zoom out by 5%"

                            data-tooltip="Zoom out (-5%)"

                        >

                            <Minus size={16} strokeWidth={2.4} />

                        </button>

                        <button

                            type="button"

                            className="interface-stepper-display"

                            onClick={handleResetZoom}

                            aria-label={`Current zoom: ${interfaceZoom}%. Click to reset.`}

                            data-tooltip={interfaceZoom !== 100 ? "Reset to 100%" : "Default scale (100%)"}

                        >

                            {interfaceZoom}%

                        </button>

                        <button

                            type="button"

                            className="interface-stepper-btn"

                            onClick={handleZoomIn}

                            disabled={interfaceZoom >= MAX_ZOOM}

                            aria-label="Zoom in by 5%"

                            data-tooltip="Zoom in (+5%)"

                        >

                            <Plus size={16} strokeWidth={2.4} />

                        </button>

                    </div>

                </div>



            </div>



            {/* Episode Card Color Picker Modal */}

            <ColorPickerModal

                isOpen={isColorPickerOpen}

                initialColor={episodeCardBgColor}

                onClose={() => {

                    if (!didSelectRef.current) {

                        // Cancelled (ESC / overlay / X) — revert live preview to last committed color

                        applyEpisodeCardCssVariables('solid', episodeCardBgColor);

                    }

                    didSelectRef.current = false;

                    setIsColorPickerOpen(false);

                }}

                onChange={(liveColor) => {

                    // Live CSS preview only — no store write to avoid feedback loop

                    applyEpisodeCardCssVariables('solid', liveColor);

                }}

                onSelect={(newColor) => {

                    // Commit to store; mark that this close is a confirm, not a cancel

                    didSelectRef.current = true;

                    updateEpisodeCardBg('solid', newColor);

                    setIsColorPickerOpen(false);

                }}

            />

        </div>

    );

};

