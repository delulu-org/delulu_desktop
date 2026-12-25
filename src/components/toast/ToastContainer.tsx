import React from 'react';
import { useToastStore } from './toastStore';
import './ToastContainer.css';

export const ToastContainer: React.FC = () => {
    const message = useToastStore((s) => s.message);
    const variant = useToastStore((s) => s.variant);
    const actionLabel = useToastStore((s) => s.actionLabel);
    const onClick = useToastStore((s) => s.onClick);
    const clearToast = useToastStore((s) => s.clearToast);

    if (!message) return null;

    const variantClass = variant !== 'default' ? ` delulu-toast--${variant}` : '';
    const clickableClass = onClick ? ' delulu-toast--clickable' : '';

    const handleClick = () => {
        if (!onClick) return;
        clearToast();
        onClick();
    };

    return (
        <div
            className={`delulu-toast${variantClass}${clickableClass}`}
            role={onClick ? 'button' : 'status'}
            tabIndex={onClick ? 0 : undefined}
            aria-live="polite"
            onClick={onClick ? handleClick : undefined}
            onKeyDown={
                onClick
                    ? (e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleClick();
                          }
                      }
                    : undefined
            }
        >
            <span>{message}</span>
            {actionLabel && <span className="delulu-toast-action">{actionLabel}</span>}
        </div>
    );
};
