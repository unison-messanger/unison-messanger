import styles from './AuthLoading.module.css';
import { type FC } from 'react';

interface AuthLoadingProps {
    label?: string;
}

export const AuthLoading: FC<AuthLoadingProps> = ({ label = 'Loading…' }) => {
    return (
        <div className={styles.root} role="status" aria-live="polite">
            <p className={styles.label}>{label}</p>
        </div>
    );
}
