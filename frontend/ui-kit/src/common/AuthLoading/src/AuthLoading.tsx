import { Text } from '../../Text/src';
import styles from './AuthLoading.module.css';
import { type FC } from 'react';

export interface AuthLoadingProps {
    label?: string;
}

export const AuthLoading: FC<AuthLoadingProps> = ({ label = 'Loading…' }) => {
    return (
        <div className={styles.root} role="status" aria-live="polite">
            <Text as="p" className={styles.label}>{label}</Text>
        </div>
    );
}
