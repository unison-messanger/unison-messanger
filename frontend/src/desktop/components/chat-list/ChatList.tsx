import type { ChatPreview } from '@/entities/chat';
import { ChatListItem } from './ChatListItem';
import styles from './ChatList.module.css';
import { type FC } from 'react';

interface ChatListProps {
    chats: ChatPreview[];
    activeChatId: string | null;
}

export const ChatList: FC<ChatListProps> = ({ chats, activeChatId }) => {
    return (
        <ul className={styles.list} role="list">
            {chats.map((chat) => (
                <li key={chat.id}>
                    <ChatListItem chat={chat} isActive={chat.id === activeChatId} />
                </li>
            ))}
        </ul>
    );
}
