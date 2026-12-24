import React from 'react';
import { useToastStore } from './toastStore';
import './ToastContainer.css';

export const ToastContainer: React.FC = () => {
    const message = useToastStore((s) => s.message);
    const variant = useToastStore((s) => s.variant);

    if (!message) return null;

    const variantClass = variant !== 'default' ? ` delulu-toast--${variant}` : '';

    return (
        <div className={`delulu-toast${variantClass}`} role="status" aria-live="polite">
            <span>{message}</span>
        </div>
    );
};
