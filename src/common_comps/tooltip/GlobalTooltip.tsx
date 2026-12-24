import React, { useState, useEffect, useRef, useCallback, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import './Tooltip.css';

export type TooltipSide = 'top' | 'right' | 'bottom' | 'left';
export type TooltipAlign = 'start' | 'center' | 'end';

export const customContentMap = new WeakMap<HTMLElement, React.ReactNode>();

interface ActiveTooltip {
    content: React.ReactNode;
    target: HTMLElement;
    side: TooltipSide;
    offset: number;
}

interface Position {
    top: number;
    left: number;
}

// Global warm-up / skip delay state (native OS-style)
let globalIsWarm = false;
let globalCooldownTimer: ReturnType<typeof setTimeout> | null = null;
const SKIP_DELAY_THRESHOLD = 350; // ms

function setWarm(warm: boolean) {
    if (globalCooldownTimer) {
        clearTimeout(globalCooldownTimer);
        globalCooldownTimer = null;
    }
    globalIsWarm = warm;
    if (warm) {
        globalCooldownTimer = setTimeout(() => {
            globalIsWarm = false;
            globalCooldownTimer = null;
        }, SKIP_DELAY_THRESHOLD);
    }
}

export function GlobalTooltip() {
    const [activeTooltip, setActiveTooltip] = useState<ActiveTooltip | null>(null);
    const [position, setPosition] = useState<Position | null>(null);
    const tooltipRef = useRef<HTMLDivElement | null>(null);
    const delayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const currentTargetRef = useRef<HTMLElement | null>(null);

    const hide = useCallback(() => {
        if (delayTimerRef.current) {
            clearTimeout(delayTimerRef.current);
            delayTimerRef.current = null;
        }
        if (currentTargetRef.current) {
            currentTargetRef.current = null;
            setWarm(true);
        }
        setActiveTooltip(null);
        setPosition(null);
    }, []);

    const updatePosition = useCallback(() => {
        if (!activeTooltip || !tooltipRef.current) return;
        const targetRect = activeTooltip.target.getBoundingClientRect();
        const tooltipEl = tooltipRef.current;
        const tooltipWidth = tooltipEl.offsetWidth;
        const tooltipHeight = tooltipEl.offsetHeight;
        const offset = activeTooltip.offset;
        const side = activeTooltip.side;

        let top = 0;
        let left = 0;

        if (side === 'top') {
            top = targetRect.top - tooltipHeight - offset;
            left = targetRect.left + (targetRect.width - tooltipWidth) / 2;
        } else if (side === 'bottom') {
            top = targetRect.bottom + offset;
            left = targetRect.left + (targetRect.width - tooltipWidth) / 2;
        } else if (side === 'left') {
            left = targetRect.left - tooltipWidth - offset;
            top = targetRect.top + (targetRect.height - tooltipHeight) / 2;
        } else if (side === 'right') {
            left = targetRect.right + offset;
            top = targetRect.top + (targetRect.height - tooltipHeight) / 2;
        }

        const PADDING = 8;
        left = Math.max(PADDING, Math.min(left, window.innerWidth - tooltipWidth - PADDING));
        top = Math.max(PADDING, Math.min(top, window.innerHeight - tooltipHeight - PADDING));

        setPosition({ top: Math.round(top), left: Math.round(left) });
    }, [activeTooltip]);

    useLayoutEffect(() => {
        if (activeTooltip) {
            updatePosition();
        }
    }, [activeTooltip, updatePosition]);

    // Global event listeners to detect tooltips and kill default browser tooltips
    useEffect(() => {
        // Strip native titles so browser never displays default tooltips
        const sanitizeNativeTitle = (el: HTMLElement) => {
            if (el.tagName === 'IFRAME') return;
            const title = el.getAttribute('title');
            if (title && title.trim()) {
                el.setAttribute('data-delulu-tooltip', title.trim());
                el.removeAttribute('title');
            }
        };

        const handlePointerOver = (e: MouseEvent) => {
            const target = e.target as HTMLElement | null;
            if (!target || target.tagName === 'IFRAME') return;

            const tooltipEl = target.closest<HTMLElement>(
                '[data-tooltip], [title], [data-delulu-tooltip]'
            );

            if (!tooltipEl) {
                if (currentTargetRef.current && !currentTargetRef.current.contains(target)) {
                    hide();
                }
                return;
            }

            sanitizeNativeTitle(tooltipEl);

            const customContent = customContentMap.get(tooltipEl);
            const textContent =
                tooltipEl.getAttribute('data-tooltip') ||
                tooltipEl.getAttribute('data-delulu-tooltip');

            const content = customContent || textContent;
            if (!content || (typeof content === 'string' && !content.trim())) {
                hide();
                return;
            }

            if (currentTargetRef.current === tooltipEl) return;
            currentTargetRef.current = tooltipEl;

            // Determine optimal side
            let side = tooltipEl.getAttribute('data-tooltip-side') as TooltipSide | null;
            const rect = tooltipEl.getBoundingClientRect();
            if (!side) {
                if (rect.left < 90) side = 'right';
                else if (rect.top < 70) side = 'bottom';
                else if (rect.bottom > window.innerHeight - 70) side = 'top';
                else side = 'top';
            }

            const offsetAttr = tooltipEl.getAttribute('data-tooltip-offset');
            const offset = offsetAttr ? parseInt(offsetAttr, 10) : 10;

            if (delayTimerRef.current) clearTimeout(delayTimerRef.current);

            const openTooltip = () => {
                setActiveTooltip({
                    content,
                    target: tooltipEl,
                    side,
                    offset,
                });
            };

            if (globalIsWarm) {
                openTooltip();
            } else {
                delayTimerRef.current = setTimeout(openTooltip, 400);
            }
        };

        const handlePointerOut = (e: MouseEvent) => {
            const related = e.relatedTarget as HTMLElement | null;
            if (currentTargetRef.current && (!related || !currentTargetRef.current.contains(related))) {
                hide();
            }
        };

        const handleImmediateDismiss = () => {
            hide();
        };

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') hide();
        };

        // MutationObserver to pre-emptively remove native `title` attributes across the entire app
        const observer = new MutationObserver((mutations) => {
            for (const mutation of mutations) {
                if (mutation.type === 'attributes' && mutation.attributeName === 'title') {
                    const el = mutation.target as HTMLElement;
                    if (el instanceof HTMLElement) sanitizeNativeTitle(el);
                } else if (mutation.type === 'childList') {
                    mutation.addedNodes.forEach((node) => {
                        if (node instanceof HTMLElement) {
                            sanitizeNativeTitle(node);
                            node.querySelectorAll<HTMLElement>('[title]').forEach(sanitizeNativeTitle);
                        }
                    });
                }
            }
        });

        observer.observe(document.body, {
            attributes: true,
            attributeFilter: ['title'],
            childList: true,
            subtree: true,
        });

        // Initial sweep
        document.querySelectorAll<HTMLElement>('[title]').forEach(sanitizeNativeTitle);

        document.addEventListener('mouseover', handlePointerOver, { passive: true });
        document.addEventListener('mouseout', handlePointerOut, { passive: true });
        document.addEventListener('mousedown', handleImmediateDismiss, { passive: true });
        document.addEventListener('scroll', handleImmediateDismiss, { passive: true, capture: true });
        document.addEventListener('keydown', handleKeyDown);

        return () => {
            observer.disconnect();
            document.removeEventListener('mouseover', handlePointerOver);
            document.removeEventListener('mouseout', handlePointerOut);
            document.removeEventListener('mousedown', handleImmediateDismiss);
            document.removeEventListener('scroll', handleImmediateDismiss, { capture: true });
            document.removeEventListener('keydown', handleKeyDown);
            if (delayTimerRef.current) clearTimeout(delayTimerRef.current);
        };
    }, [hide]);

    if (!activeTooltip) return null;

    return createPortal(
        <div
            ref={tooltipRef}
            role="tooltip"
            className={`delulu-tooltip delulu-tooltip--${activeTooltip.side}`}
            style={{
                top: position ? `${position.top}px` : '-9999px',
                left: position ? `${position.left}px` : '-9999px',
                opacity: position ? 1 : 0,
            }}
        >
            {activeTooltip.content}
        </div>,
        document.body
    );
}

export default GlobalTooltip;

