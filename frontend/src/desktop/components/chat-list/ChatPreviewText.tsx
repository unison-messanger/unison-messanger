import styles from './ChatPreviewText.module.css';

interface ChatPreviewTextProps {
    children: string;
    className?: string;
}

export function ChatPreviewText({ children, className }: ChatPreviewTextProps) {
    return (
        <span className={[styles.preview, className].filter(Boolean).join(' ')}>
            {children}
        </span>
    );
}
