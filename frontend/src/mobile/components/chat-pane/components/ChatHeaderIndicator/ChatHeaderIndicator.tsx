import type { PeerPresence } from '@/entities/chat-pane/model/types';
import { formatPresenceLabel } from '@/entities/chat-pane/lib';
import { PresenceIndicator } from '@/shared/ui/Indicators/PresenceIndicator';
import { useTranslation } from '@/shared/i18n';
import { TypingIndicator } from '../../../../../shared/ui/Indicators/TypingIndicator';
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
        return <TypingIndicator />;
    }

    const presenceLabel = formatPresenceLabel(presence, t);

    return <PresenceIndicator presenceLabel={presenceLabel} isOnline={presence.online} />;
};
