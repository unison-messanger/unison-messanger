import { Text } from '../../Text/src';
import styles from './ChatTitle.module.css';
import { type FC } from 'react';

export interface ChatTitleProps {
    children: string;
    className?: string;
}

export const ChatTitle: FC<ChatTitleProps> = ({ children, className }) => {
    return (
        <Text rows={1} className={[styles.title, className].filter(Boolean).join(' ')}>
            {children}
        </Text>
    );
}
