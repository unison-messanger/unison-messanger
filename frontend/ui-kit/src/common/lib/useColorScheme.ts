import { useSyncExternalStore } from 'react';

const subscribe = (notify: () => void) => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const observer = new MutationObserver(notify);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    media.addEventListener('change', notify);
    return () => { observer.disconnect(); media.removeEventListener('change', notify); };
};

const getSnapshot = (): 'light' | 'dark' => {
    const theme = document.documentElement.dataset.theme;
    return theme === 'light' || theme === 'dark' ? theme
        : window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
};

/** Use the chosen appearance for image assets as well as CSS colors. */
export function useColorScheme() {
    return useSyncExternalStore(subscribe, getSnapshot, () => 'light' as const);
}
