import { Text } from '../../Text/src';
import type { FC, ReactNode } from 'react';
import styles from './MessengerEmptyState.module.css';

export interface MessengerEmptyStateProps {
    title: ReactNode;
    hint: ReactNode;
    action?: ReactNode;
}

export const MessengerEmptyState: FC<MessengerEmptyStateProps> = ({ title, hint, action }) => (
    <div className={styles.emptyState}>
        <Text as="h2" className={styles.emptyTitle}>{title}</Text>
        <Text as="p" className={styles.emptyHint}>{hint}</Text>
        {action}
    </div>
);
