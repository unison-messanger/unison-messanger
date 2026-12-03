import { formatPresenceLabel } from '@/entities/chat-pane/lib/formatPresenceLabel';
import type { PeerPresence } from '@/entities/chat-pane/model/types';
import { useTranslation } from '@/shared/i18n';
import { DesktopChatHeader, PresenceIndicator, TypingIndicator } from '@unison-messanger/ui-kit';
import type { FC } from 'react';
export type { PeerPresence };

interface ChatHeaderProps {
    title: string;
    avatarUrl: string | null;
    presence: PeerPresence | null;
    onSearchHistory: () => void;
    onOpenDetails: () => void;
}

export const ChatHeader: FC<ChatHeaderProps> = ({ title, avatarUrl, presence, onSearchHistory, onOpenDetails }) => {
    const { t } = useTranslation();
    const presenceLabel = formatPresenceLabel(presence, t);
    return (
        <DesktopChatHeader
            title={title}
            avatarUrl={avatarUrl}
            onSearchHistory={onSearchHistory} searchHistoryLabel={t('messenger.searchHistory')} onOpenDetails={onOpenDetails} detailsLabel={t('messenger.chatDetails')}
            indicator={presence?.isTyping
                ? <TypingIndicator label={t('messenger.typing')} fontSize={12} />
                : presenceLabel ? <PresenceIndicator presenceLabel={presenceLabel} isOnline={Boolean(presence?.online)} /> : null}
        />
    );
};
