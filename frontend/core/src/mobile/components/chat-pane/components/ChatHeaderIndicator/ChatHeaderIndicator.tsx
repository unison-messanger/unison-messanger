import type { PeerPresence } from '@/entities/chat-pane/model/types';
import { formatPresenceLabel } from '@/entities/chat-pane/lib';
import { PresenceIndicator, TypingIndicator } from '@unison-messanger/ui-kit';
import { useTranslation } from '@/shared/i18n';
import { type FC } from 'react';

interface ChatHeaderIndicatorProps {
    presence: PeerPresence | null;
}

export const ChatHeaderIndicator: FC<ChatHeaderIndicatorProps> = ({ presence }) => {
    const { t } = useTranslation();

    if (!presence) {
        return null;
    }

    if (presence.isTyping) {
        return <TypingIndicator label={t('messenger.typing')} />;
    }

    const presenceLabel = formatPresenceLabel(presence, t);

    return <PresenceIndicator presenceLabel={presenceLabel} isOnline={presence.online} />;
};
