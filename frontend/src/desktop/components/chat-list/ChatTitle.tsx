import styles from './ChatTitle.module.css';

interface ChatTitleProps {
    children: string;
    className?: string;
}

export function ChatTitle({ children, className }: ChatTitleProps) {
    return (
        <span className={[styles.title, className].filter(Boolean).join(' ')}>
            {children}
        </span>
    );
}
