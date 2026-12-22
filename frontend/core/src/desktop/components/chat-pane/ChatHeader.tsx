import { formatPresenceLabel } from '@/entities/chat-pane/lib/formatPresenceLabel';
import type { PeerPresence } from '@/entities/chat-pane/model/types';
import { useTranslation } from '@/shared/i18n';
import { DesktopChatHeader, PresenceIndicator, TypingIndicator, type ProfileOrigin } from '@unison-messanger/ui-kit';
import { peerProfileLabels } from '@/features/profile/peerProfileLabels';
import type { FC } from 'react';
export type { PeerPresence };

interface ChatHeaderProps {
    title: string;
    avatarUrl: string | null;
    presence: PeerPresence | null;
    onSearchHistory: () => void;
    onOpenDetails: () => void;
    onOpenProfile?: (origin: ProfileOrigin) => void;
}

export const ChatHeader: FC<ChatHeaderProps> = ({ title, avatarUrl, presence, onSearchHistory, onOpenDetails, onOpenProfile }) => {
    const { t, locale } = useTranslation();
    const presenceLabel = formatPresenceLabel(presence, t);
    return (
        <DesktopChatHeader
            title={title}
            avatarUrl={avatarUrl}
            onOpenProfile={onOpenProfile} profileLabel={peerProfileLabels(t, locale)('title')}
            onSearchHistory={onSearchHistory} searchHistoryLabel={t('messenger.searchHistory')} onOpenDetails={onOpenDetails} detailsLabel={t('messenger.chatDetails')}
            indicator={presence?.isTyping
                ? <TypingIndicator label={t('messenger.typing')} fontSize={12} />
                : presenceLabel ? <PresenceIndicator presenceLabel={presenceLabel} isOnline={Boolean(presence?.online)} /> : null}
        />
    );
};
