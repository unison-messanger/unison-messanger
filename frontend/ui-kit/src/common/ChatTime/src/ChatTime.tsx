import { Text } from '../../Text/src';
import styles from './ChatTime.module.css';
import { type FC } from 'react';

export interface ChatTimeProps {
    value: string;
    children: string;
    className?: string;
}

export const ChatTime: FC<ChatTimeProps> = ({ value, children, className }) => {
    return (
        <Text as="time"
            className={[styles.time, className].filter(Boolean).join(' ')}
            dateTime={value}
        >
            {children}
        </Text>
    );
}
