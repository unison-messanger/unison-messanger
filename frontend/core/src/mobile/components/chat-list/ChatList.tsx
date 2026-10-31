import type { FC } from 'react';
import type { ChatPreview } from '@/entities/chat';
import { MobileChatList } from '@unison-messanger/ui-kit';
import { ChatListItem } from './ChatListItem';

interface ChatListProps {
    chats: ChatPreview[];
    activeChatId: string | null;
}

export const ChatList: FC<ChatListProps> = ({ chats, activeChatId }) => (
    <MobileChatList items={chats.map((chat) => ({
        key: chat.id,
        content: <ChatListItem chat={chat} isActive={chat.id === activeChatId} />,
    }))} />
);
