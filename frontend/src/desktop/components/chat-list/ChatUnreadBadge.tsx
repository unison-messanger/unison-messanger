import styles from './ChatUnreadBadge.module.css';

interface ChatUnreadBadgeProps {
    count: number;
    className?: string;
}

export function ChatUnreadBadge({ count, className }: ChatUnreadBadgeProps) {
    if (count <= 0) {
        return null;
    }

    return (
        <span className={[styles.unread, className].filter(Boolean).join(' ')}>
            {count}
        </span>
    );
}
