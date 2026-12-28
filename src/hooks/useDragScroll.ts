import { useEffect, useRef, type RefObject } from 'react';

/** Enables click-and-drag horizontal scrolling on a scrollable container while suppressing accidental card clicks after a drag. */
export function useDragScroll(ref: RefObject<HTMLElement | null>): void {
    const attachedElRef = useRef<HTMLElement | null>(null);
    const cleanupRef = useRef<(() => void) | null>(null);

    useEffect(() => {
        const el = ref.current;
        if (el === attachedElRef.current) return;

        cleanupRef.current?.();
        cleanupRef.current = null;
        attachedElRef.current = el;
        if (!el) return;

        let isDown = false;
        let dragged = false;
        let startX = 0;
        let startScroll = 0;

        const onDragStart = (e: DragEvent) => {
            e.preventDefault();
        };

        const onMouseDown = (e: MouseEvent) => {
            if (e.button !== 0) return;
            // Prevent native browser image/text drag from hijacking the swipe.
            e.preventDefault();
            isDown = true;
            dragged = false;
            startX = e.pageX;
            startScroll = el.scrollLeft;
        };

        const onMouseMove = (e: MouseEvent) => {
            if (!isDown) return;
            const dx = e.pageX - startX;
            if (!dragged && Math.abs(dx) > 5) {
                dragged = true;
                el.style.cursor = 'grabbing';
                el.style.userSelect = 'none';
            }
            if (dragged) {
                el.scrollLeft = startScroll - dx;
            }
        };

        const onMouseUp = () => {
            if (!isDown) return;
            isDown = false;
            el.style.cursor = '';
            el.style.userSelect = '';
            if (dragged) {
                const suppressClick = (ev: MouseEvent) => {
                    ev.preventDefault();
                    ev.stopPropagation();
                };
                el.addEventListener('click', suppressClick, { capture: true });
                // Clear on the next tick so a mouseup outside the row never leaves the blocker armed.
                window.setTimeout(() => {
                    el.removeEventListener('click', suppressClick, { capture: true });
                }, 0);
            }
        };

        el.addEventListener('dragstart', onDragStart);
        el.addEventListener('mousedown', onMouseDown);
        window.addEventListener('mousemove', onMouseMove);
        window.addEventListener('mouseup', onMouseUp);

        cleanupRef.current = () => {
            el.removeEventListener('dragstart', onDragStart);
            el.removeEventListener('mousedown', onMouseDown);
            window.removeEventListener('mousemove', onMouseMove);
            window.removeEventListener('mouseup', onMouseUp);
        };
    });

    useEffect(() => {
        return () => {
            cleanupRef.current?.();
            cleanupRef.current = null;
            attachedElRef.current = null;
        };
    }, []);
}
