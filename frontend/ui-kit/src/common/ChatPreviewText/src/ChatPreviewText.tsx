import { Text } from '../../Text/src';
import styles from './ChatPreviewText.module.css';
import { type FC } from 'react';

export interface ChatPreviewTextProps {
    children: string;
    className?: string;
}

export const ChatPreviewText: FC<ChatPreviewTextProps> = ({ children, className }) => {
    return (
        <Text rows={1} className={[styles.preview, className].filter(Boolean).join(' ')}>
            {children}
        </Text>
    );
}
