import styles from './AuthLoading.module.css';

interface AuthLoadingProps {
    label?: string;
}

export function AuthLoading({ label = 'Loading…' }: AuthLoadingProps) {
    return (
        <div className={styles.root} role="status" aria-live="polite">
            <p className={styles.label}>{label}</p>
        </div>
    );
}
