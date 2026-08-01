import type { TranslationKey } from '@/shared/i18n';
import type { PeerPresence } from '../model/types';
import { formatLastSeen } from './formatLastSeen';

export function formatPresenceLabel(
    presence: PeerPresence | null,
    t: (key: TranslationKey) => string,
): string | null {
    if (!presence) {
        return null;
    }

    if (presence.isTyping) {
        return null;
    }

    if (presence.online) {
        return t('messenger.online');
    }

    if (!presence.lastSeen) {
        return t('messenger.lastSeen');
    }

    const formatted = formatLastSeen(presence.lastSeen);
    if (!formatted) {
        return t('messenger.lastSeen');
    }

    return t('messenger.lastSeenAt').replace('{time}', formatted);
}
