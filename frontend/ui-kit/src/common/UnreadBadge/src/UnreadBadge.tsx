import { Text } from '../../Text/src';
import styles from './UnreadBadge.module.css';
import { type FC } from 'react';

export interface UnreadBadgeProps {
    count: number;
    className?: string;
}

export const UnreadBadge: FC<UnreadBadgeProps> = ({ count, className }) => {
    if (count <= 0) {
        return null;
    }

    return (
        <Text className={[styles.unread, className].filter(Boolean).join(' ')}>
            {count}
        </Text>
    );
}
