import React from 'react';
import { TooltipSide, TooltipAlign, customContentMap } from './GlobalTooltip';

export interface TooltipProps {
    content: React.ReactNode;
    children: React.ReactElement;
    side?: TooltipSide;
    align?: TooltipAlign;
    offset?: number;
    disabled?: boolean;
    className?: string;
}

export function Tooltip({
    content,
    children,
    side = 'top',
    offset = 10,
    disabled = false,
    className = '',
}: TooltipProps) {
    if (!React.isValidElement(children) || disabled || !content) {
        return children;
    }

    const child = children as React.ReactElement<any>;
    const childProps = child.props || {};

    const handleRef = (node: HTMLElement | null) => {
        if (node) {
            if (typeof content !== 'string') {
                customContentMap.set(node, content);
            }
        }
        const existingRef = (child as any).ref;
        if (typeof existingRef === 'function') {
            existingRef(node);
        } else if (existingRef && typeof existingRef === 'object' && 'current' in existingRef) {
            existingRef.current = node;
        }
    };

    return React.cloneElement(child, {
        ref: handleRef,
        'data-tooltip': typeof content === 'string' ? content : ' ',
        'data-tooltip-side': side,
        'data-tooltip-offset': offset,
        className: className
            ? `${childProps.className || ''} ${className}`.trim()
            : childProps.className,
    });
}

export default Tooltip;
