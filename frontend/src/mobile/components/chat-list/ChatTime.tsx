import styles from './ChatTime.module.css';
import { type FC } from 'react';

interface ChatTimeProps {
    value: string;
    className?: string;
}

function formatChatTime(isoDate: string): string {
    const date = new Date(isoDate);
    const now = new Date();
    const isSameDay =
        date.getFullYear() === now.getFullYear() &&
        date.getMonth() === now.getMonth() &&
        date.getDate() === now.getDate();

    if (isSameDay) {
        return date.toLocaleTimeString(undefined, {
            hour: '2-digit',
            minute: '2-digit',
        });
    }

    return date.toLocaleDateString(undefined, {
        day: 'numeric',
        month: 'short',
    });
}

export const ChatTime: FC<ChatTimeProps> = ({ value, className }) => {
    return (
        <time
            className={[styles.time, className].filter(Boolean).join(' ')}
            dateTime={value}
        >
            {formatChatTime(value)}
        </time>
    );
}
