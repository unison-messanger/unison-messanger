import { useLayoutEffect, useRef, type FC, type HTMLAttributes, type ReactNode } from 'react';
import { Text } from '../../../common/Text/src';
import styles from './MobileChatPane.module.css';

export interface MobileChatPaneProps extends HTMLAttributes<HTMLDivElement> {
    header?: ReactNode;
    composer?: ReactNode;
    alert?: ReactNode;
    emptyMessage?: ReactNode;
    searching?: boolean;
    toolbar?: ReactNode;
}

export const MobileChatPane: FC<MobileChatPaneProps> = ({ header, composer, alert, emptyMessage, searching = false, toolbar, children, className, ...props }) => {
    const paneRef = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        const pane = paneRef.current;
        const viewport = window.visualViewport;
        if (!pane) return;
        if (!searching || !viewport) { pane.style.setProperty('--chat-keyboard-inset', '0px'); return; }
        const sync = () => pane.style.setProperty('--chat-keyboard-inset',
            `${Math.max(0, pane.getBoundingClientRect().bottom - viewport.height - viewport.offsetTop)}px`);
        sync();
        viewport.addEventListener('resize', sync);
        viewport.addEventListener('scroll', sync);
        window.addEventListener('resize', sync);
        return () => { viewport.removeEventListener('resize', sync); viewport.removeEventListener('scroll', sync); window.removeEventListener('resize', sync); };
    }, [searching]);
    useLayoutEffect(() => {
        const pane = paneRef.current;
        if (!pane) return;
        const composerElement = pane.querySelector<HTMLElement>('[data-message-composer]');
        const headerElement = pane.querySelector<HTMLElement>('[data-chat-header]');
        const syncHeight = () => {
            if (composerElement) pane.style.setProperty('--composer-height', `${composerElement.offsetHeight}px`);
            if (headerElement) pane.style.setProperty('--header-height', `${headerElement.offsetHeight}px`);
        };
        syncHeight();
        const observer = new ResizeObserver(syncHeight);
        if (composerElement) observer.observe(composerElement);
        if (headerElement) observer.observe(headerElement);
        return () => observer.disconnect();
    }, [header, composer, emptyMessage]);

    if (emptyMessage !== undefined) return <div {...props} className={[styles.empty, className].filter(Boolean).join(' ')}><Text as="p" className={styles.emptyTitle}>{emptyMessage}</Text></div>;
    return <div {...props} ref={paneRef} className={[styles.pane, className].filter(Boolean).join(' ')}
        data-chat-pane="" data-chat-searching={searching ? 'true' : undefined}>
        {header}
        {alert ? <Text as="p" className={styles.alert} role="alert">{alert}</Text> : null}
        {children}
        {composer}
        {toolbar}
    </div>;
};
