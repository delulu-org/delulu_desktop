import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { open as openExternal } from '@tauri-apps/plugin-shell';
import { useSettingsStore } from '../../store/useSettingsStore';
import { GeneralTab } from './tabs/GeneralTab';
import { InterfaceTab } from './tabs/InterfaceTab';
import { PlayerTab } from './tabs/PlayerTab';
import { StreamingTab } from './tabs/StreamingTab';
import { ShortcutsTab } from './tabs/ShortcutsTab';
import { UpdatesTab } from './tabs/UpdatesTab';
import './Settings.css';

export type SettingsTabId = 'general' | 'interface' | 'player' | 'streaming' | 'shortcuts' | 'updates';

interface TabItem {
    id: SettingsTabId;
    label: string;
}

const TABS: TabItem[] = [
    { id: 'general', label: 'General' },
    { id: 'interface', label: 'Interface' },
    { id: 'player', label: 'Player' },
    { id: 'streaming', label: 'Streaming' },
    { id: 'shortcuts', label: 'Shortcuts' },
    { id: 'updates', label: 'Updates' },
];

const FOOTER_LINKS: { label: string; url: string }[] = [
    { label: 'Support', url: 'https://delusion.tech/support' },
    { label: 'GitHub', url: 'https://github.com/delulu-org' },
    { label: 'Terms of Service', url: 'https://delusion.tech/terms' },
    { label: 'Privacy Policy', url: 'https://delusion.tech/privacy' },
    { label: 'Licenses', url: 'https://delusion.tech/licenses' },
];

export const Settings: React.FC = () => {
    const [searchParams, setSearchParams] = useSearchParams();
    const [activeTab, setActiveTab] = useState<SettingsTabId>('general');
    const isManualScroll = useRef(false);

    useEffect(() => {
        void useSettingsStore.getState().fetchPreferences();
        void useSettingsStore.getState().fetchEngineSettings();
    }, []);

    useEffect(() => {
        const tabParam = searchParams.get('tab') as SettingsTabId | null;
        if (!tabParam || !TABS.some((t) => t.id === tabParam)) return;

        setActiveTab(tabParam);
        isManualScroll.current = true;

        const scrollToTarget = () => {
            const target = document.getElementById(`section-${tabParam}`);
            if (target) {
                target.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        };

        const timer1 = window.setTimeout(scrollToTarget, 120);
        // Re-align once async preferences/engine settings expand sections above the target.
        const timer2 = window.setTimeout(() => {
            scrollToTarget();
            const nextParams = new URLSearchParams(searchParams);
            nextParams.delete('tab');
            setSearchParams(nextParams, { replace: true });
        }, 480);
        const unlockTimer = window.setTimeout(() => {
            isManualScroll.current = false;
        }, 1200);

        return () => {
            window.clearTimeout(timer1);
            window.clearTimeout(timer2);
            window.clearTimeout(unlockTimer);
        };
    }, [searchParams, setSearchParams]);

    const handleTabClick = (tabId: SettingsTabId) => {
        setActiveTab(tabId);
        isManualScroll.current = true;
        const target = document.getElementById(`section-${tabId}`);
        if (target) {
            target.scrollIntoView({ behavior: 'smooth', block: 'start' });
            setTimeout(() => {
                isManualScroll.current = false;
            }, 800);
        }
    };

    const handleFooterLink = async (e: React.MouseEvent<HTMLAnchorElement>, url: string) => {
        e.preventDefault();
        try {
            await openExternal(url);
        } catch (err) {
            console.warn('[Settings] openExternal failed, using window.open fallback:', err);
            window.open(url, '_blank', 'noopener,noreferrer');
        }
    };

    // ScrollSpy to highlight the active section on scroll
    useEffect(() => {
        const handleScroll = () => {
            if (isManualScroll.current) return;
            const sections = TABS.map((t) => document.getElementById(`section-${t.id}`)).filter(Boolean);
            const scrollPos = window.scrollY + 180;

            for (let i = sections.length - 1; i >= 0; i--) {
                const sec = sections[i];
                if (sec && sec.offsetTop <= scrollPos) {
                    const id = sec.id.replace('section-', '') as SettingsTabId;
                    setActiveTab(id);
                    break;
                }
            }
        };

        window.addEventListener('scroll', handleScroll, { passive: true });
        return () => window.removeEventListener('scroll', handleScroll);
    }, []);

    return (
        <div className="settings-page">
            <div className="settings-layout">
                {/* Left Sidebar Sub-tabs & Footer */}
                <aside className="settings-sidebar">
                    <nav className="settings-nav-list" aria-label="Settings navigation">
                        {TABS.map((tab) => {
                            const isActive = activeTab === tab.id;
                            return (
                                <button
                                    key={tab.id}
                                    type="button"
                                    className={`settings-tab-btn ${isActive ? 'active' : ''}`}
                                    onClick={() => handleTabClick(tab.id)}
                                >
                                    {tab.label}
                                </button>
                            );
                        })}
                    </nav>

                    {/* Bottom Links */}
                    <div className="settings-sidebar-footer">
                        {FOOTER_LINKS.map((link) => (
                            <a
                                key={link.url}
                                href={link.url}
                                title={link.url}
                                className="settings-footer-link"
                                onClick={(e) => handleFooterLink(e, link.url)}
                            >
                                {link.label}
                            </a>
                        ))}
                    </div>
                </aside>

                {/* Single Continuous Scrollable Content Area */}
                <main className="settings-content-wrapper">
                    <div className="settings-content-column">
                        {/* Section 1: General */}
                        <section id="section-general" className="settings-scroll-section">
                            <GeneralTab />
                        </section>

                        {/* Section Divider */}
                        <div className="settings-continuous-divider" />

                        {/* Section 2: Interface */}
                        <section id="section-interface" className="settings-scroll-section">
                            <InterfaceTab />
                        </section>

                        {/* Section Divider */}
                        <div className="settings-continuous-divider" />

                        {/* Section 3: Player */}
                        <section id="section-player" className="settings-scroll-section">
                            <PlayerTab />
                        </section>

                        {/* Section Divider */}
                        <div className="settings-continuous-divider" />

                        {/* Section 4: Streaming */}
                        <section id="section-streaming" className="settings-scroll-section">
                            <StreamingTab />
                        </section>

                        {/* Section Divider */}
                        <div className="settings-continuous-divider" />

                        {/* Section 5: Shortcuts */}
                        <section id="section-shortcuts" className="settings-scroll-section">
                            <ShortcutsTab />
                        </section>

                        {/* Section Divider */}
                        <div className="settings-continuous-divider" />

                        {/* Section 6: Updates */}
                        <section id="section-updates" className="settings-scroll-section">
                            <UpdatesTab />
                        </section>
                    </div>
                </main>
            </div>
        </div>
    );
};

export default Settings;
