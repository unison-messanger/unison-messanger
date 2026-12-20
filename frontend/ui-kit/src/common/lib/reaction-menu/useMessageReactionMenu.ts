import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type TouchEvent } from 'react';

export interface MessageReactionMenuPosition {
    left: number;
    top: number;
    width: number;
    height: number;
}

const LONG_PRESS_MS = 480;
const MOVE_THRESHOLD_PX = 10;

export interface UseMessageReactionMenuResult {
    menuPosition: MessageReactionMenuPosition | null;
    closeMenu: () => void;
    bubbleProps: {
        id: string;
        tabIndex: number | undefined;
        'aria-haspopup': 'menu' | undefined;
        'aria-keyshortcuts': string | undefined;
        onKeyDown: (event: KeyboardEvent) => void;
        onContextMenu: (event: MouseEvent) => void;
        onTouchStart: (event: TouchEvent) => void;
        onTouchMove: (event: TouchEvent) => void;
        onTouchEnd: () => void;
        onTouchCancel: () => void;
        onClickCapture: (event: MouseEvent) => void;
    };
}

function measureStackFromTarget(
    target: EventTarget | null,
): MessageReactionMenuPosition {
    if (!(target instanceof HTMLElement)) {
        return { left: 0, top: 0, width: 0, height: 0 };
    }

    const stack =
        target.closest('[data-bubble-stack]') ?? target.parentElement;
    if (!(stack instanceof HTMLElement)) {
        return { left: 0, top: 0, width: 0, height: 0 };
    }

    const rect = stack.getBoundingClientRect();
    return {
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
    };
}

export function useMessageReactionMenu(
    enabled = true,
): UseMessageReactionMenuResult {
    const [menuPosition, setMenuPosition] = useState<MessageReactionMenuPosition | null>(
        null,
    );
    const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const touchOriginRef = useRef<{ x: number; y: number } | null>(null);
    const touchTargetRef = useRef<EventTarget | null>(null);
    const suppressClickRef = useRef(false);
    const bubbleId = useId();
    const restoreFocus = useRef(false);

    useLayoutEffect(() => {
        if (menuPosition || !restoreFocus.current) return;
        restoreFocus.current = false;
        if (document.activeElement === document.body) {
            document.getElementById(bubbleId)?.focus({ preventScroll: true });
        }
    }, [menuPosition, bubbleId]);

    const clearLongPress = useCallback(() => {
        if (longPressTimerRef.current !== null) {
            clearTimeout(longPressTimerRef.current);
            longPressTimerRef.current = null;
        }
        touchOriginRef.current = null;
        touchTargetRef.current = null;
    }, []);

    useEffect(() => {
        if (!enabled) {
            clearLongPress();
        }
        return clearLongPress;
    }, [clearLongPress, enabled]);

    const openMenuAt = useCallback(
        (geometry: MessageReactionMenuPosition) => {
            if (!enabled) {
                return;
            }
            setMenuPosition(geometry);
        },
        [enabled],
    );

    const closeMenu = useCallback(() => {
        setMenuPosition(null);
    }, []);

    const bubbleProps: UseMessageReactionMenuResult['bubbleProps'] = {
        id: bubbleId,
        tabIndex: enabled ? 0 : undefined,
        'aria-haspopup': enabled ? 'menu' : undefined,
        'aria-keyshortcuts': enabled ? 'Shift+F10 ContextMenu' : undefined,
        onKeyDown: event => {
            if (!enabled || event.target !== event.currentTarget) return;
            if (event.key !== 'ContextMenu' && event.key !== 'Enter' && !(event.shiftKey && event.key === 'F10')) return;
            event.preventDefault();
            clearLongPress();
            restoreFocus.current = true;
            openMenuAt(measureStackFromTarget(event.currentTarget));
        },
        onContextMenu: (event: MouseEvent) => {
            if (!enabled) {
                return;
            }
            event.preventDefault();
            clearLongPress();
            openMenuAt(measureStackFromTarget(event.currentTarget));
        },
        onTouchStart: (event: TouchEvent) => {
            if (!enabled || event.touches.length !== 1) {
                return;
            }
            const touch = event.touches[0];
            touchOriginRef.current = { x: touch.clientX, y: touch.clientY };
            touchTargetRef.current = event.currentTarget;
            if (longPressTimerRef.current !== null) {
                clearTimeout(longPressTimerRef.current);
            }
            longPressTimerRef.current = setTimeout(() => {
                if (!touchOriginRef.current) {
                    return;
                }
                suppressClickRef.current = true;
                if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
                    navigator.vibrate(12);
                }
                openMenuAt(measureStackFromTarget(touchTargetRef.current));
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
