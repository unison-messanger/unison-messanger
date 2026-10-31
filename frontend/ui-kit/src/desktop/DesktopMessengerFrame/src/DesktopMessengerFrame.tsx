import type { FC, ReactNode } from 'react';
import { MessengerShell } from '../../../common/MessengerShell/src';
import styles from './DesktopMessengerFrame.module.css';

export interface DesktopMessengerFrameProps {
    sidebar: ReactNode;
    children: ReactNode;
    overlay?: ReactNode;
}

export const DesktopMessengerFrame: FC<DesktopMessengerFrameProps> = ({ sidebar, children, overlay }) => (
    <MessengerShell className={styles.wallpaper}>
        <aside className={styles.sidebar}>{sidebar}</aside>
        <main className={styles.pane}>{children}</main>
        {overlay}
    </MessengerShell>
);
