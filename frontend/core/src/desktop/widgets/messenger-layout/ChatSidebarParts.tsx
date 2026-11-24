import type { FC, ReactNode } from 'react';
import { getCurrentAvatarUrl, type UserProfile } from '@/entities/user';
import { useTranslation } from '@/shared/i18n';
import { DesktopChatSidebarHeader, MessengerEmptyState } from '@unison-messanger/ui-kit';
import { useNavigate } from 'react-router';

interface ChatSidebarHeaderProps {
    profile: UserProfile;
    onOpenProfile: () => void;
    searchQuery: string;
    onSearchQueryChange: (value: string) => void;
}

export const ChatSidebarHeader: FC<ChatSidebarHeaderProps> = (props) => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    return <DesktopChatSidebarHeader
        displayName={props.profile.displayName}
        avatarSrc={getCurrentAvatarUrl(props.profile)}
        onOpenProfile={props.onOpenProfile}
        menuLabel={t('messenger.profile')}
        favoriteMessagesLabel={t('messenger.favoriteMessages')}
        settingsLabel={t('messenger.settings')}
        onOpenSettings={() => navigate('/settings')}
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
