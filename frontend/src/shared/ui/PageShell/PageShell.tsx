import type { ReactNode } from 'react';
import styles from './PageShell.module.css';

interface PageShellProps {
    children: ReactNode;
    contentClassName?: string;
}

export const PageShell = ({ children, contentClassName }: PageShellProps) => {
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
