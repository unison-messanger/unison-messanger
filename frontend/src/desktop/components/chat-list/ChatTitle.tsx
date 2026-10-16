import styles from './ChatTitle.module.css';
import { type FC } from 'react';

interface ChatTitleProps {
    children: string;
    className?: string;
}

export const ChatTitle: FC<ChatTitleProps> = ({ children, className }) => {
    return (
        <span className={[styles.title, className].filter(Boolean).join(' ')}>
            {children}
        </span>
    );
}
