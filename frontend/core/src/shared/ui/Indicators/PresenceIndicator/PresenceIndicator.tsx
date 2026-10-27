import styles from '../presence.module.css';
import { type FC } from 'react';

interface PresenceIndicatorProps {
    presenceLabel: string | null;
    isOnline: boolean;
}

export const PresenceIndicator: FC<PresenceIndicatorProps> = ({
    presenceLabel,
    isOnline,
}) => {
    return (
        <span
            className={`${styles.presence} ${isOnline ? styles.presenceOnline : ''}`}
        >
            {presenceLabel ?? ''}
        </span>
    );
}
