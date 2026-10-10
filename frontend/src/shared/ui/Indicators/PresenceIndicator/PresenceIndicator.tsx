import styles from '../presence.module.css';

interface PresenceIndicatorProps {
    presenceLabel: string | null;
    isOnline: boolean;
}

export function PresenceIndicator({
    presenceLabel,
    isOnline,
}: PresenceIndicatorProps) {
    return (
        <span
            className={`${styles.presence} ${isOnline ? styles.presenceOnline : ''}`}
        >
            {presenceLabel ?? ''}
        </span>
    );
}
