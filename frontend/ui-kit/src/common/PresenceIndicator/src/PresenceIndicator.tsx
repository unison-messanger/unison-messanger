import { Text } from '../../Text/src';
import styles from './PresenceIndicator.module.css';
import { type FC } from 'react';

export interface PresenceIndicatorProps {
    presenceLabel: string | null;
    isOnline: boolean;
}

export const PresenceIndicator: FC<PresenceIndicatorProps> = ({
    presenceLabel,
    isOnline,
}) => {
    return (
        <Text rows={1}
            className={`${styles.presence} ${isOnline ? styles.presenceOnline : ''}`}
        >
            {presenceLabel ?? ''}
        </Text>
    );
}
