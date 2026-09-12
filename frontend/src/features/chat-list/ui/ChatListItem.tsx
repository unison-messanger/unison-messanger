'use client';

import Link from 'next/link';
import type { ChatPreview } from '@/entities/chat';
import { useTranslation } from '@/shared/i18n';
import { Avatar } from '@/shared/ui';
import { ChatPreviewText } from './ChatPreviewText';
import { ChatTime } from './ChatTime';
import { ChatTitle } from './ChatTitle';
import { ChatUnreadBadge } from './ChatUnreadBadge';
import styles from './ChatList.module.css';

interface ChatListItemProps {
    chat: ChatPreview;
    isActive: boolean;
}

function previewText(
    chat: ChatPreview,
    t: (key: 'messenger.previewPhoto' | 'messenger.previewVideo' | 'messenger.previewFile') => string,
): string {
    if (chat.lastMessage.trim()) {
        return chat.lastMessage;
    }
    switch (chat.lastMessageKind) {
        case 'image':
            return t('messenger.previewPhoto');
        case 'video':
            return t('messenger.previewVideo');
        case 'file':
            return t('messenger.previewFile');
        default:
            return '';
    }
}

export function ChatListItem({ chat, isActive }: ChatListItemProps) {
    const { t } = useTranslation();

    return ( 
        <Link
            href={`/chats/${chat.id}`}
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
                    <ChatPreviewText>{previewText(chat, t)}</ChatPreviewText>
                    <ChatUnreadBadge count={chat.unreadCount} />
                </div>
            </div>
        </Link>
    );
}
