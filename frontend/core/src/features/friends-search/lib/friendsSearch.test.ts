import { describe, expect, it } from 'vitest';
import type { Chat } from '@/entities/chat';
import type { UserProfile } from '@/entities/user';
import {
    chatMatchesFriendsSearchQuery,
    excludeKnownChatUsers,
    filterChatsByFriendsSearchQuery,
    isFriendsSearchQueryReady,
    normalizeFriendsSearchQuery,
} from './friendsSearch';

function createChat(overrides: Partial<Chat> = {}): Chat {
    return {
        id: 'chat-1',
        title: 'Анна Иванова',
        avatarUrl: null,
        lastMessage: '',
        lastMessageAt: '2026-09-16T00:00:00.000Z',
        unreadCount: 0,
        lastReadAt: null,
        peerLastReadAt: null,
        peerUserId: 'user-anna',
        peerUsername: 'anna',
        memberIds: ['user-anna'],
        ...overrides,
    };
}

function createUser(overrides: Partial<UserProfile> = {}): UserProfile {
    return {
        id: 'user-anna',
        username: 'anna',
        displayName: 'Анна Иванова',
        avatar: '',
        bio: '',
        createdAt: '',
        updatedAt: '',
        avatars: [],
        ...overrides,
    };
}

describe('normalizeFriendsSearchQuery', () => {
    it('strips @ and lowercases the query', () => {
        expect(normalizeFriendsSearchQuery('  @Anna  ')).toBe('anna');
    });
});

describe('isFriendsSearchQueryReady', () => {
    it('requires at least two characters after normalization', () => {
        expect(isFriendsSearchQueryReady('a')).toBe(false);
        expect(isFriendsSearchQueryReady('@a')).toBe(false);
        expect(isFriendsSearchQueryReady('an')).toBe(true);
        expect(isFriendsSearchQueryReady('@an')).toBe(true);
    });
});

describe('chatMatchesFriendsSearchQuery', () => {
    it('finds an existing direct chat by exact peer ID even when global results omit the peer', () => {
        const chat = createChat({ peerUserId: 'aa4a-B123' });
        const peer = createUser({ id: chat.peerUserId });
        expect(excludeKnownChatUsers([peer], [chat], 'me')).toEqual([]);
        expect(filterChatsByFriendsSearchQuery([chat], ' AA4A-b123 ')).toEqual([chat]);
        expect(filterChatsByFriendsSearchQuery([chat], 'aa4a')).toEqual([]);
    });

    it('matches nickname and display name', () => {
        const chat = createChat();

        expect(chatMatchesFriendsSearchQuery(chat, 'ann')).toBe(true);
        expect(chatMatchesFriendsSearchQuery(chat, '@anna')).toBe(true);
        expect(chatMatchesFriendsSearchQuery(chat, 'иван')).toBe(true);
        expect(chatMatchesFriendsSearchQuery(chat, 'max')).toBe(false);
    });
});

describe('filterChatsByFriendsSearchQuery', () => {
    it('returns only matching chats when the query is ready', () => {
        const chats = [
            createChat(),
            createChat({
                id: 'chat-max',
                title: 'Максим Петров',
                peerUserId: 'user-max',
                peerUsername: 'max',
            }),
        ];

        expect(filterChatsByFriendsSearchQuery(chats, 'm')).toHaveLength(0);
        expect(filterChatsByFriendsSearchQuery(chats, 'max')).toEqual([chats[1]]);
    });
});

describe('excludeKnownChatUsers', () => {
    it('hides the current user and people with an existing chat', () => {
        const users = [
            createUser(),
            createUser({ id: 'user-max', username: 'max', displayName: 'Максим' }),
            createUser({ id: 'me', username: 'me', displayName: 'Я' }),
        ];
        const chats = [createChat()];

        expect(excludeKnownChatUsers(users, chats, 'me')).toEqual([users[1]]);
    });
});
