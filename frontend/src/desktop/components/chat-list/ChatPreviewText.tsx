import styles from './ChatPreviewText.module.css';
import { type FC } from 'react';

interface ChatPreviewTextProps {
    children: string;
    className?: string;
}

export const ChatPreviewText: FC<ChatPreviewTextProps> = ({ children, className }) => {
    return (
        <span className={[styles.preview, className].filter(Boolean).join(' ')}>
            {children}
        </span>
    );
}
