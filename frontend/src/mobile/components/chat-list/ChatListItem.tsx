import { Link } from 'react-router';
import type { ChatPreview } from '@/entities/chat';
import { getChatPreviewText } from '@/features/chat-list';
import { useTranslation } from '@/shared/i18n';
import { Avatar } from '@/shared/ui';
import { ChatPreviewText } from './ChatPreviewText';
import { ChatTime } from './ChatTime';
import { ChatTitle } from './ChatTitle';
import { ChatUnreadBadge } from './ChatUnreadBadge';
import styles from './ChatList.module.css';
import { type FC } from 'react';

interface ChatListItemProps {
    chat: ChatPreview;
    isActive: boolean;
}

export const ChatListItem: FC<ChatListItemProps> = ({ chat, isActive }) => {
    const { t } = useTranslation();

    return (
        <Link
            to={`/chats/${chat.id}`}
            className={[styles.item, isActive ? styles.itemActive : ''].filter(Boolean).join(' ')}
            aria-current={isActive ? 'page' : undefined}
        >
            <Avatar src={chat.avatarUrl} name={chat.title} size={48} />
            <div className={styles.body}>
                <div className={styles.topRow}>
                    <ChatTitle>{chat.title}</ChatTitle>
                    <ChatTime value={chat.lastMessageAt} />
                </div>
                <div className={styles.bottomRow}>
                    <ChatPreviewText>{getChatPreviewText(chat, t)}</ChatPreviewText>
                    <ChatUnreadBadge count={chat.unreadCount} />
                </div>
            </div>
        </Link>
    );
}
