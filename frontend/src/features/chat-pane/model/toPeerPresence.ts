import type { PeerPresence, PresenceUserPayload } from './types';

export function toPeerPresence(user: PresenceUserPayload): PeerPresence | null {
    if (!user.user_id) {
        return null;
    }

    return {
        online: Boolean(user.online),
        lastSeen: typeof user.last_seen === 'string' ? user.last_seen : null,
        isTyping: false,
    };
}

export function presenceMapFromUsers(
    users: PresenceUserPayload[],
): Record<string, PeerPresence> {
    const next: Record<string, PeerPresence> = {};

    for (const user of users) {
        const presence = toPeerPresence(user);
        if (presence && user.user_id) {
            next[user.user_id] = presence;
        }
    }

    return next;
}

export function withTypingState(
    previous: PeerPresence | undefined,
    isTyping: boolean,
): PeerPresence {
    return {
        online: previous?.online ?? true,
        lastSeen: previous?.lastSeen ?? null,
        isTyping,
    };
}

export function mergePresenceKeepTyping(
    previous: PeerPresence | undefined,
    next: PeerPresence,
): PeerPresence {
    return {
        ...next,
        isTyping: previous?.isTyping ?? false,
    };
}
