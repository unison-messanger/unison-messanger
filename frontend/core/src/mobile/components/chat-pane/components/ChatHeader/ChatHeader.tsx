import type { PeerPresence } from '@/entities/chat-pane/model/types';
import { useTranslation } from '@/shared/i18n';
import { MobileChatHeader } from '@unison-messanger/ui-kit';
import { Link } from 'react-router';
import { ChatHeaderIndicator } from '../ChatHeaderIndicator';
import type { FC } from 'react';

interface ChatHeaderProps {
    title: string;
    avatarUrl: string | null;
    presence: PeerPresence | null;
    onSearchHistory: () => void;
    onOpenDetails: () => void;
}

export const ChatHeader: FC<ChatHeaderProps> = ({ title, avatarUrl, presence, onSearchHistory, onOpenDetails }) => {
    const { t } = useTranslation();
    return <MobileChatHeader title={title} avatarUrl={avatarUrl} onSearchHistory={onSearchHistory} searchHistoryLabel={t('messenger.searchHistory')} onOpenDetails={onOpenDetails} detailsLabel={t('messenger.chatDetails')} indicator={<ChatHeaderIndicator presence={presence} />} backLabel={t('messenger.backToChats')} backLink={<Link to="/" />} />;
};
