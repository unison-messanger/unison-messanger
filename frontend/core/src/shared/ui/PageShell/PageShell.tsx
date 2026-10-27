import type { ReactNode, FC } from 'react';
import styles from './PageShell.module.css';

interface PageShellProps {
    children: ReactNode;
    contentClassName?: string;
}

export const PageShell: FC<PageShellProps> = ({ children, contentClassName }) => {
    return (
        <div className={styles.page}>
            <div
                className={[styles.content, contentClassName].filter(Boolean).join(' ')}
            >
                {children}
            </div>
        </div>
    );
};
