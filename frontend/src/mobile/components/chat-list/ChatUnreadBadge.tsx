import styles from './ChatUnreadBadge.module.css';
import { type FC } from 'react';

interface ChatUnreadBadgeProps {
    count: number;
    className?: string;
}

export const ChatUnreadBadge: FC<ChatUnreadBadgeProps> = ({ count, className }) => {
    if (count <= 0) {
        return null;
    }

    return (
        <span className={[styles.unread, className].filter(Boolean).join(' ')}>
            {count}
        </span>
    );
}
