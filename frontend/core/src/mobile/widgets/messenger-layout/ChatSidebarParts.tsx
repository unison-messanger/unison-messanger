import type { FC, ReactNode } from 'react';
import type { UserProfile } from '@/entities/user';
import { useTranslation } from '@/shared/i18n';
import { MobileChatSidebarHeader, MessengerEmptyState } from '@unison-messanger/ui-kit';

interface ChatSidebarHeaderProps {
    profile: UserProfile;
    onOpenProfile: () => void;
    onCreateGroup: () => void;
    searchQuery: string;
    onSearchQueryChange: (value: string) => void;
}

export const ChatSidebarHeader: FC<ChatSidebarHeaderProps> = (props) => {
    const { t } = useTranslation();
    return <MobileChatSidebarHeader
        profile={{
            name: props.profile.displayName,
            avatarSrc: props.profile.avatar,
            label: t('messenger.profile'),
            onOpen: props.onOpenProfile,
        }}
        createGroupLabel={t('messenger.createGroup')}
        onCreateGroup={props.onCreateGroup}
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
