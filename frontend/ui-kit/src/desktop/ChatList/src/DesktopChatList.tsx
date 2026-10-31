import type { FC, Key, ReactNode } from 'react';
import styles from './DesktopChatList.module.css';

export interface DesktopChatListProps {
    items: ReadonlyArray<{ key: Key; content: ReactNode }>;
}

export const DesktopChatList: FC<DesktopChatListProps> = ({ items }) => (
    <ul className={styles.list} role="list">
        {items.map((item) => <li key={item.key}>{item.content}</li>)}
    </ul>
);
