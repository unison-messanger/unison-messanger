import type { PeerPresence } from '@/entities/chat-pane/model/types';
import { useTranslation } from '@/shared/i18n';
import { chatSearchLabels } from '@/features/chat-tools/chatSearchLabels';
import { MobileChatHeader, type ProfileOrigin } from '@unison-messanger/ui-kit';
import { peerProfileLabels } from '@/features/profile/peerProfileLabels';
import { Link } from 'react-router';
import { ChatHeaderIndicator } from '../ChatHeaderIndicator';
import type { FC } from 'react';

interface ChatHeaderProps {
    title: string;
    avatarUrl: string | null;
    presence: PeerPresence | null;
    onSearchHistory: () => void;
    onOpenDetails: () => void;
    onOpenProfile?: (origin: ProfileOrigin) => void;
    isSearching: boolean;
    searchValue: string;
    onSearchChange: (value: string) => void;
    onCloseSearch: () => void;
}

export const ChatHeader: FC<ChatHeaderProps> = ({
    title, avatarUrl, presence, onSearchHistory, onOpenDetails, onOpenProfile,
    isSearching, searchValue, onSearchChange, onCloseSearch,
}) => {
    const { t, locale } = useTranslation();
    const labels = chatSearchLabels(t, locale);
    return <MobileChatHeader title={title} avatarUrl={avatarUrl}
        onSearchHistory={onSearchHistory} searchHistoryLabel={t('messenger.searchHistory')}
        isSearching={isSearching} searchValue={searchValue} onSearchChange={onSearchChange}
        onCloseSearch={onCloseSearch} searchPlaceholder={labels('searchInChat')} closeSearchLabel={t('common.close')} clearSearchLabel={labels('clear')}
        onOpenDetails={onOpenDetails} detailsLabel={t('messenger.chatDetails')}
        onOpenProfile={onOpenProfile} profileLabel={peerProfileLabels(t, locale)('title')}
        indicator={<ChatHeaderIndicator presence={presence} />}
        backLabel={t('messenger.backToChats')} backLink={<Link to="/" />} />;
};
