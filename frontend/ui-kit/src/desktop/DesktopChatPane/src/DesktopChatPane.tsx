import { useLayoutEffect, useRef, type FC, type HTMLAttributes, type ReactNode } from 'react';
import { Text } from '../../../common/Text/src';
import styles from './DesktopChatPane.module.css';

export interface DesktopChatPaneProps extends HTMLAttributes<HTMLDivElement> {
    header?: ReactNode;
    composer?: ReactNode;
    alert?: ReactNode;
    emptyMessage?: ReactNode;
    sidePanel?: ReactNode;
}

export const DesktopChatPane: FC<DesktopChatPaneProps> = ({ header, composer, alert, emptyMessage, sidePanel, children, className, ...props }) => {
    const paneRef = useRef<HTMLDivElement>(null);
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
    return <div className={styles.layout}>
        <div {...props} ref={paneRef} className={[styles.pane, className].filter(Boolean).join(' ')} data-chat-pane="">
            {header}
            {alert ? <Text as="p" className={styles.alert} role="alert">{alert}</Text> : null}
            {children}
            {composer}
        </div>
        {sidePanel ? <aside className={styles.sidePanel}>{sidePanel}</aside> : null}
    </div>;
};
