import type { ReactNode } from 'react';
import styles from './MessengerShell.module.css';

interface MessengerShellProps {
    children: ReactNode;
    className?: string;
}

export const MessengerShell = ({ children, className }: MessengerShellProps) => {
    return (
        <div className={[styles.shell, className].filter(Boolean).join(' ')}>
            {children}
        </div>
    );
};
