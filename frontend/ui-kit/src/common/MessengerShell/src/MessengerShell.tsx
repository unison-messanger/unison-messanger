import type { ReactNode, FC } from 'react';
import styles from './MessengerShell.module.css';

export interface MessengerShellProps {
    children: ReactNode;
    className?: string;
}

export const MessengerShell: FC<MessengerShellProps> = ({ children, className }) => {
    return (
        <div className={[styles.shell, className].filter(Boolean).join(' ')}>
            {children}
        </div>
    );
};
