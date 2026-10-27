import type { Chat } from '../model/types';

/** Set to `true` to preview the empty chat-list state. */
export const USE_EMPTY_CHAT_LIST = false;

export const MOCK_CHATS: Chat[] = [
    {
        id: 'chat-anna',
        peerUserId: 'user-anna',
        peerUsername: 'anna',
        memberIds: ['user-anna'],
        title: 'Анна Иванова',
        avatarUrl: null,
        lastMessage: 'Привет! Как дела?',
        lastMessageAt: '2026-07-26T10:30:00.000Z',
        unreadCount: 2,
        lastReadAt: '2026-07-26T10:28:00.000Z',
        peerLastReadAt: null,
    },
    {
        id: 'chat-max',
        peerUserId: 'user-max',
        peerUsername: 'max',
        memberIds: ['user-max'],
        title: 'Максим Петров',
        avatarUrl: null,
        lastMessage: 'Созвонимся вечером?',
        lastMessageAt: '2026-07-25T18:12:00.000Z',
        unreadCount: 0,
        lastReadAt: '2026-07-25T18:12:00.000Z',
        peerLastReadAt: '2026-07-25T18:12:00.000Z',
    },
    {
        id: 'chat-team',
        peerUserId: 'user-team',
        peerUsername: 'unison',
        memberIds: ['user-team'],
        title: 'Команда Unison',
        avatarUrl: null,
        lastMessage: 'Добро пожаловать в мессенджер',
        lastMessageAt: '2026-07-24T09:00:00.000Z',
        unreadCount: 1,
        lastReadAt: null,
        peerLastReadAt: null,
    },
];
