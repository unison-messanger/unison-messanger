import type { FC, ReactNode } from 'react';
import type { UserProfile } from '@/entities/user';
import { useTranslation } from '@/shared/i18n';
import { MobileChatSidebarHeader, MessengerEmptyState } from '@unison-messanger/ui-kit';

interface ChatSidebarHeaderProps {
    profile: UserProfile;
    onOpenProfile: () => void;
    searchQuery: string;
    onSearchQueryChange: (value: string) => void;
}

export const ChatSidebarHeader: FC<ChatSidebarHeaderProps> = (props) => {
    const { t } = useTranslation();
    return <MobileChatSidebarHeader
        searchPlaceholder={t('messenger.chatSearchPlaceholder')}
        searchQuery={props.searchQuery}
        onSearchQueryChange={props.onSearchQueryChange}
    />;
};

export const EmptyChatList: FC<{ action?: ReactNode }> = ({ action }) => {
    const { t } = useTranslation();
    return <MessengerEmptyState title={t('messenger.startConversation')} hint={t('messenger.startConversationHint')} action={action} />;
};

export const EmptyChatPane: FC = () => {
    const { t } = useTranslation();
    return <MessengerEmptyState title={t('messenger.selectChat')} hint={t('messenger.selectChatHint')} />;
};
