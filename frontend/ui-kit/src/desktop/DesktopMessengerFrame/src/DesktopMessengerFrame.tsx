import { useLayoutEffect, useRef, type FC, type ReactNode } from 'react';
import { MessengerShell } from '../../../common/MessengerShell/src';
import styles from './DesktopMessengerFrame.module.css';

export interface DesktopMessengerFrameProps {
    sidebar: ReactNode;
    children: ReactNode;
    overlay?: ReactNode;
    sidebarContentKey?: string;
}

export const DesktopMessengerFrame: FC<DesktopMessengerFrameProps> = ({ sidebar, children, overlay, sidebarContentKey }) => {
    const sidebarRef = useRef<HTMLElement>(null);
    const previousKey = useRef(sidebarContentKey);
    useLayoutEffect(() => {
        if (previousKey.current === sidebarContentKey) return;
        previousKey.current = sidebarContentKey;
        sidebarRef.current?.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
    }, [sidebarContentKey]);
    return <MessengerShell className={styles.wallpaper}>
        <aside ref={sidebarRef} className={styles.sidebar}>{sidebar}</aside>
        <main className={styles.pane}>{children}</main>
        {overlay}
    </MessengerShell>;
};
