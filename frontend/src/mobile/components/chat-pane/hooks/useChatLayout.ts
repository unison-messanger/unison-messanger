import { useEffect, useRef } from 'react';
import styles from '../ChatPane.module.css';

export function useChatLayout(
    chatId: string | undefined,
    loading: boolean,
    error: string | null,
) {
    const paneRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const pane = paneRef.current;
        const composer = pane?.querySelector(`.${styles.composer}`);
        const header = pane?.querySelector('header');
        if (!pane) {
            return;
        }

        const syncHeight = () => {
            if (composer instanceof HTMLElement) {
                pane.style.setProperty('--composer-height', `${composer.offsetHeight}px`);
            }
            if (header instanceof HTMLElement) {
                pane.style.setProperty('--header-height', `${header.offsetHeight}px`);
            }
        };

        syncHeight();
        const observer = new ResizeObserver(syncHeight);
        if (composer instanceof HTMLElement) {
            observer.observe(composer);
        }
        if (header instanceof HTMLElement) {
            observer.observe(header);
        }
        return () => observer.disconnect();
    }, [chatId, loading, error]);

    return { paneRef };
}