import type { FC } from 'react';
import type { ChatPreview } from '@/entities/chat';
import { DesktopChatList } from '@unison-messanger/ui-kit';
import { ChatListItem } from './ChatListItem';

interface ChatListProps {
    chats: ChatPreview[];
    activeChatId: string | null;
}

export const ChatList: FC<ChatListProps> = ({ chats, activeChatId }) => (
    <DesktopChatList items={chats.map((chat) => ({
        key: chat.id,
        content: <ChatListItem chat={chat} isActive={chat.id === activeChatId} />,
    }))} />
);
