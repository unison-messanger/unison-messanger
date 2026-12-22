import { useEffect, useRef, useState, type FC, type ReactNode } from 'react';
import { MessengerShell } from '../../../common/MessengerShell/src';
import styles from './MobileMessengerFrame.module.css';

const PANE_SLIDE_MS = 320;

export interface MobileMessengerFrameProps {
    sidebar: ReactNode;
    children: ReactNode;
    showPane: boolean;
    wallpaperPane?: boolean;
    overlay?: ReactNode;
    bottomNavigation?: ReactNode;
    showBottomNavigationWithPane?: boolean;
}

export const MobileMessengerFrame: FC<MobileMessengerFrameProps> = ({ sidebar, children, showPane, wallpaperPane, overlay, bottomNavigation, showBottomNavigationWithPane }) => {
    const [slideReady, setSlideReady] = useState(false);
    const [keepPaneContent, setKeepPaneContent] = useState(showPane);
    const paneContentRef = useRef<ReactNode>(children);

    if (showPane) paneContentRef.current = children;

    useEffect(() => { setSlideReady(true); }, []);
    useEffect(() => {
        if (showPane) {
            setKeepPaneContent(true);
            return;
        }
        const timeout = window.setTimeout(() => {
            setKeepPaneContent(false);
            paneContentRef.current = null;
        }, PANE_SLIDE_MS);
        return () => window.clearTimeout(timeout);
    }, [showPane]);

    return (
        <MessengerShell className={styles.shell}>
            <div className={styles.stage}>
                <div className={[styles.track, slideReady ? styles.trackReady : '', showPane ? styles.trackOpen : ''].filter(Boolean).join(' ')}>
                    <aside className={styles.sidebar} aria-hidden={showPane} inert={showPane}>{sidebar}</aside>
                    <main className={[styles.pane, wallpaperPane ? styles.wallpaper : ''].filter(Boolean).join(' ')} aria-hidden={!showPane} inert={!showPane}>
                        {showPane ? children : keepPaneContent ? paneContentRef.current : null}
                    </main>
                </div>
            </div>
            {overlay}
            {!showPane || showBottomNavigationWithPane ? bottomNavigation : null}
        </MessengerShell>
    );
};
