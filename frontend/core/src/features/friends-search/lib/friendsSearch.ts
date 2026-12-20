import type { Chat } from '@/entities/chat';
import type { UserProfile } from '@/entities/user';

export const FRIENDS_SEARCH_MIN_LENGTH = 2;
export const FRIENDS_SEARCH_DEBOUNCE_MS = 300;

export function normalizeFriendsSearchQuery(query: string): string {
    return query.trim().replace(/^@+/, '').toLowerCase();
}

export function isFriendsSearchQueryReady(query: string): boolean {
    return normalizeFriendsSearchQuery(query).length >= FRIENDS_SEARCH_MIN_LENGTH;
}

export function chatMatchesFriendsSearchQuery(
    chat: Pick<Chat, 'title' | 'peerUsername' | 'peerUserId'>,
    query: string,
): boolean {
    const normalized = normalizeFriendsSearchQuery(query);

    if (normalized.length < FRIENDS_SEARCH_MIN_LENGTH) {
        return false;
    }

    const title = chat.title.toLowerCase();
    const username = (chat.peerUsername ?? '').toLowerCase();

    return chat.peerUserId.toLowerCase() === normalized || title.includes(normalized) || username.includes(normalized);
}

export function filterChatsByFriendsSearchQuery(chats: Chat[], query: string): Chat[] {
    if (!isFriendsSearchQueryReady(query)) {
        return [];
    }

    return chats.filter((chat) => chatMatchesFriendsSearchQuery(chat, query));
}

export function excludeKnownChatUsers(
    users: UserProfile[],
    chats: Array<Pick<Chat, 'peerUserId'>>,
    ownUserId: string | null,
): UserProfile[] {
    const knownIds = new Set(chats.map((chat) => chat.peerUserId).filter(Boolean));

    if (ownUserId) {
        knownIds.add(ownUserId);
    }

    return users.filter((user) => !knownIds.has(user.id));
}
