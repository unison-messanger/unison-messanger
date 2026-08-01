'use client';

import { useCallback, useRef, useState, type MouseEvent, type TouchEvent } from 'react';
import type { ReactionMenuPosition } from '../ui/ReactionMenu';

const LONG_PRESS_MS = 480;
const MOVE_THRESHOLD_PX = 10;

interface UseMessageReactionMenuResult {
    menuPosition: ReactionMenuPosition | null;
    closeMenu: () => void;
    bubbleProps: {
        onContextMenu: (event: MouseEvent) => void;
        onTouchStart: (event: TouchEvent) => void;
        onTouchMove: (event: TouchEvent) => void;
        onTouchEnd: () => void;
        onTouchCancel: () => void;
        onClickCapture: (event: MouseEvent) => void;
    };
}

export function useMessageReactionMenu(
    enabled = true,
): UseMessageReactionMenuResult {
    const [menuPosition, setMenuPosition] = useState<ReactionMenuPosition | null>(
        null,
    );
    const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const touchOriginRef = useRef<{ x: number; y: number } | null>(null);
    const suppressClickRef = useRef(false);

    const clearLongPress = useCallback(() => {
        if (longPressTimerRef.current) {
            clearTimeout(longPressTimerRef.current);
            longPressTimerRef.current = null;
        }
        touchOriginRef.current = null;
    }, []);

    const openMenuAt = useCallback(
        (x: number, y: number) => {
            if (!enabled) {
                return;
            }
            setMenuPosition({ x, y });
        },
        [enabled],
    );

    const closeMenu = useCallback(() => {
        setMenuPosition(null);
    }, []);

    const bubbleProps = {
        onContextMenu: (event: MouseEvent) => {
            if (!enabled) {
                return;
            }
            event.preventDefault();
            clearLongPress();
            openMenuAt(event.clientX, event.clientY);
        },
        onTouchStart: (event: TouchEvent) => {
            if (!enabled || event.touches.length !== 1) {
                return;
            }
            const touch = event.touches[0];
            touchOriginRef.current = { x: touch.clientX, y: touch.clientY };
            if (longPressTimerRef.current) {
                clearTimeout(longPressTimerRef.current);
            }
            longPressTimerRef.current = setTimeout(() => {
                const origin = touchOriginRef.current;
                if (!origin) {
                    return;
                }
                suppressClickRef.current = true;
                if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
                    navigator.vibrate(12);
                }
                openMenuAt(origin.x, origin.y);
                longPressTimerRef.current = null;
            }, LONG_PRESS_MS);
        },
        onTouchMove: (event: TouchEvent) => {
            const origin = touchOriginRef.current;
            if (!origin || event.touches.length !== 1) {
                return;
            }
            const touch = event.touches[0];
            const dx = touch.clientX - origin.x;
            const dy = touch.clientY - origin.y;
            if (dx * dx + dy * dy > MOVE_THRESHOLD_PX * MOVE_THRESHOLD_PX) {
                clearLongPress();
            }
        },
        onTouchEnd: () => {
            clearLongPress();
        },
        onTouchCancel: () => {
            clearLongPress();
        },
        onClickCapture: (event: MouseEvent) => {
            if (!suppressClickRef.current) {
                return;
            }
            event.preventDefault();
            event.stopPropagation();
            suppressClickRef.current = false;
        },
    };

    return {
        menuPosition,
        closeMenu,
        bubbleProps,
    };
}
