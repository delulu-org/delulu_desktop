import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { motion } from 'framer-motion';
import { delulu, type AudioDevice } from '@delulu/shell';
import './AudioDeviceModal.css';

interface AudioDeviceModalProps {
    isOpen?: boolean;
    onClose: () => void;
}

let cachedAudioDevices: AudioDevice[] = [];
let cachedCurrentDevice = 'auto';

export const AudioDeviceModal: React.FC<AudioDeviceModalProps> = ({ isOpen = true, onClose }) => {
    const [devices, setDevices] = useState<AudioDevice[]>(cachedAudioDevices);
    const [currentDevice, setCurrentDevice] = useState<string>(cachedCurrentDevice);

    useEffect(() => {
        if (!isOpen) return;

        delulu.player.getAudioDevices()
            .then((devList) => {
                if (devList) {
                    cachedAudioDevices = devList;
                    setDevices(devList);
                }
            })
            .catch(console.warn);

        delulu.player.getCurrentAudioDevice()
            .then((cur) => {
                if (cur) {
                    cachedCurrentDevice = cur;
                    setCurrentDevice(cur);
                }
            })
            .catch(console.warn);
    }, [isOpen]);

    // Handle ESC key
    useEffect(() => {
        if (!isOpen) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                e.stopPropagation();
                onClose();
            }
        };
        window.addEventListener('keydown', handleKeyDown, true);
        return () => window.removeEventListener('keydown', handleKeyDown, true);
    }, [isOpen, onClose]);

    const handleSelect = async (name: string) => {
        try {
            await delulu.player.setAudioDevice(name);
            setCurrentDevice(name);
        } catch (err) {
            console.error('Failed to set audio device:', err);
        }
    };

    if (!isOpen) return null;

    return (
        <motion.div
            className="frame-audio-panel"
            onClick={(e) => e.stopPropagation()}
            onWheel={(e) => e.stopPropagation()}
            initial={{ opacity: 0, y: 8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
        >
            <button
                type="button"
                className="frame-audio-close"
                onClick={onClose}
                title="Close"
                aria-label="Close"
            >
                <X size={22} />
            </button>
            <div className="frame-audio-column">
                <h4 className="frame-audio-col-title">Audio Output Device</h4>
                <div className="frame-audio-scroll">
                    {devices.map((device) => {
                        const isSelected =
                            currentDevice === device.name ||
                            (currentDevice === '' && device.name === 'auto');
                        return (
                            <button
                                key={device.name}
                                type="button"
                                className={`frame-audio-btn ${isSelected ? 'is-active' : ''}`}
                                onClick={() => handleSelect(device.name)}
                            >
                                <span className="frame-audio-name">
                                    {device.description || device.name}
                                </span>
                                {isSelected && <span className="frame-audio-dot" />}
                            </button>
                        );
                    })}
                    {devices.length === 0 && (
                        <div className="frame-audio-empty">No devices found</div>
                    )}
                </div>
            </div>
        </motion.div>
    );
};
