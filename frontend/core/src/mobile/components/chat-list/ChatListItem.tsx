import type { FC } from 'react';
import { Link } from 'react-router';
import type { ChatPreview } from '@/entities/chat';
import { formatChatTime, getChatPreviewText } from '@/features/chat-list';
import { useTranslation } from '@/shared/i18n';
import { MobileChatListItem } from '@unison-messanger/ui-kit';

interface ChatListItemProps {
    chat: ChatPreview;
    isActive: boolean;
}

export const ChatListItem: FC<ChatListItemProps> = ({ chat, isActive }) => {
    const { t } = useTranslation();
    return <MobileChatListItem
        link={<Link to={`/chats/${chat.id}`} />}
        title={chat.title}
        avatarUrl={chat.avatarUrl}
        preview={getChatPreviewText(chat, t)}
        dateTime={chat.lastMessageAt}
        time={formatChatTime(chat.lastMessageAt)}
        unreadCount={chat.unreadCount}
        isActive={isActive}
    />;
};
