import type { FC, Key, ReactNode } from 'react';
import styles from './MobileChatList.module.css';

export interface MobileChatListProps {
    items: ReadonlyArray<{ key: Key; content: ReactNode }>;
}

export const MobileChatList: FC<MobileChatListProps> = ({ items }) => (
    <ul className={styles.list} role="list">
        {items.map((item) => <li key={item.key}>{item.content}</li>)}
    </ul>
);
