import type { KeyboardEvent } from 'react';

export function handleReactionMenuKey(event: KeyboardEvent<HTMLDivElement>) {
    const { key, currentTarget, target } = event;
    if (!['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft', 'Home', 'End', 'Tab'].includes(key)) return;
    if (key !== 'Tab' && !(target instanceof HTMLElement && target.matches('[role="menuitem"]'))) return;
    const items = Array.from(currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)'))
        .filter(item => !item.closest('[inert]'));
    if (!items.length) return;
    event.preventDefault();
    const current = items.findIndex(item => item === target);
    const backwards = key === 'ArrowUp' || key === 'ArrowLeft' || (key === 'Tab' && event.shiftKey);
    const next = key === 'Home' ? 0 : key === 'End' ? items.length - 1
        : (current + (backwards ? -1 : 1) + items.length) % items.length;
    items[next]?.focus();
}
