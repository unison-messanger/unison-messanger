import type { ChatPreview } from '@/entities/chat';
import { ChatListItem } from './ChatListItem';
import styles from './ChatList.module.css';

interface ChatListProps {
    chats: ChatPreview[];
    activeChatId: string | null;
}

export function ChatList({ chats, activeChatId }: ChatListProps) {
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
