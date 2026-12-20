import { useLayoutEffect, useRef } from 'react';

export interface ProfileOrigin {
    left: number;
    top: number;
    width: number;
    height: number;
}

/** Grow a profile from the avatar that opened it, then return to that avatar. */
export function useProfileTransition(onClose: () => void, origin?: ProfileOrigin) {
    const ref = useRef<HTMLDialogElement>(null);
    const animation = useRef<Animation | null>(null);
    const closing = useRef(false);
    const initialOrigin = useRef(origin);

    useLayoutEffect(() => {
        const dialog = ref.current;
        if (!dialog) return;
        const from = initialOrigin.current;
        // Safari does not focus a button when it is tapped. Keep the actual
        // source avatar so dismissal can restore keyboard navigation there.
        const source = from && document.elementFromPoint(from.left + from.width / 2, from.top + from.height / 2)?.closest('button, a');
        const opener = source instanceof HTMLElement ? source : document.activeElement;
        dialog.showModal();
        dialog.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
        const rect = dialog.getBoundingClientRect();
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (!reduced && typeof dialog.animate === 'function') {
            const transform = from
                ? `translate(${from.left + from.width / 2 - rect.left - rect.width / 2}px, ${from.top + from.height / 2 - rect.top - rect.height / 2}px) scale(${from.width / rect.width}, ${from.height / rect.height})`
                : 'translateY(24px) scale(.96)';
            animation.current = dialog.animate([
                { transform, borderRadius: '50%', opacity: .35 },
                { transform: 'none', borderRadius: '0px', opacity: 1 },
            ], { duration: 580, easing: 'cubic-bezier(.16, 1, .3, 1)' });
        }
        return () => {
            animation.current?.cancel();
            dialog.close();
            if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
        };
    }, []);

    const close = () => {
        const dialog = ref.current;
        if (closing.current || !dialog) return;
        closing.current = true;
        animation.current?.cancel();
        const from = initialOrigin.current;
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || typeof dialog.animate !== 'function') {
            onClose();
            return;
        }
        const rect = dialog.getBoundingClientRect();
        const transform = from
            ? `translate(${from.left + from.width / 2 - rect.left - rect.width / 2}px, ${from.top + from.height / 2 - rect.top - rect.height / 2}px) scale(${from.width / rect.width}, ${from.height / rect.height})`
            : 'translateY(24px) scale(.96)';
        animation.current = dialog.animate([
            { transform: 'none', borderRadius: '0px', opacity: 1 },
            { transform, borderRadius: '50%', opacity: 0 },
        ], { duration: 320, easing: 'cubic-bezier(.4, 0, .6, 1)', fill: 'forwards' });
        void animation.current.finished.then(onClose, () => {});
    };

    return { ref, close };
}
