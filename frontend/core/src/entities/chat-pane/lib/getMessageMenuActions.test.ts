import { createElement, type ComponentProps } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DesktopReactionMenu } from '@unison-messanger/ui-kit';
import { MessageBubble as DesktopBubble } from '@/desktop/components/chat-pane/MessageBubble';
import { MessageBubble as MobileBubble } from '@/mobile/components/chat-pane/MessageBubble';
import type { Chat } from '@/entities/chat';
import type { Message } from '@/entities/message';
import { getMessageMenuActions } from './getMessageMenuActions';

const menu = vi.hoisted(() => vi.fn<(_props: ComponentProps<typeof DesktopReactionMenu>) => null>(() => null));
vi.mock('@unison-messanger/ui-kit', () => ({
    DesktopReactionMenu: menu,
    MobileReactionMenu: menu,
    MessageBubble: () => null,
    MessageReactions: () => null,
    useMessageReactionMenu: () => ({ menuPosition: { top: 0, left: 0, width: 100, height: 48 }, closeMenu: vi.fn() }),
}));
vi.mock('@/shared/i18n', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('auth/client', () => ({ getAccessToken: () => `test.${btoa(JSON.stringify({ userId: 'viewer' }))}.token` }));

afterEach(() => menu.mockClear());

const baseChat: Chat = {
    id: 'room', type: 'group', title: 'Team', memberIds: ['viewer', 'peer'], peerUserId: '', peerUsername: null,
    avatarUrl: null, lastMessage: '', lastMessageAt: '', lastReadAt: null, peerLastReadAt: null, unreadCount: 0,
};

const incoming: Message = {
    id: 'message', chatId: 'room', senderId: 'peer', isMine: false, kind: 'text', content: 'hello',
    attachments: [], reactions: [], replyTo: null, createdAt: '2026-01-01T10:00:00Z', isRead: false,
};

describe.each([['desktop', DesktopBubble], ['mobile', MobileBubble]] as const)('%s message menu', (_, Bubble) => {
    it.each([
        ['direct', 'viewer', 'owner', true, true],
        ['direct', 'viewer', 'owner', false, true],
        ['direct', 'peer', 'member', true, true],
        ['direct', 'peer', 'member', false, true],
        ['group', 'viewer', 'owner', true, true],
        ['group', 'viewer', 'owner', false, true],
        ['group', 'viewer', 'member', false, true],
        ['group', 'peer', 'admin', true, true],
        ['group', 'peer', 'admin', false, false],
        ['group', 'peer', 'member', true, true],
        ['group', 'peer', 'member', false, false],
        ['group', 'peer', 'owner', false, false],
        ['group', undefined, 'owner', false, false],
    ] as const)('%s created by %s, role %s, author %s', (type, createdBy, role, isMine, canDeleteForAll) => {
        const chat: Chat = {
            ...baseChat, type, createdBy, peerUserId: type === 'direct' ? 'peer' : '',
            members: [{ userId: 'viewer', role }],
        };
        const message = { ...incoming, isMine, senderId: isMine ? 'viewer' : 'peer' };
        const onDelete = vi.fn();
        const onEdit = vi.fn();
        renderToStaticMarkup(createElement(Bubble, { chat, message, userPreviews: {}, onDelete, onEdit }));
        const [actions] = menu.mock.calls[0];
        expect(onDelete).not.toHaveBeenCalled();
        expect(actions.deleteForMe?.label).toBe('messenger.deleteForMe');
        actions.deleteForMe?.onSelect();
        expect(onDelete).toHaveBeenCalledWith(message.id, 'self');
        expect(Boolean(actions.onEdit)).toBe(isMine);
        if (canDeleteForAll) {
            expect(actions.deleteForEveryone?.label).toBe(type === 'direct'
                ? 'messenger.deleteForEveryoneWithName' : 'messenger.deleteForAllParticipants');
            actions.deleteForEveryone?.onSelect();
            expect(onDelete).toHaveBeenCalledWith(message.id, 'everyone');
        } else {
            expect(actions.deleteForEveryone).toBeUndefined();
        }
    });
});

it('allows deleting inaccessible messages and attachments without enabling editing', () => {
    for (const message of [{ ...incoming, kind: 'file' as const }, { ...incoming, decryptionUnavailable: true }]) {
        expect(getMessageMenuActions(baseChat, 'peer', message, key => key)).toEqual({
            canEdit: false, deleteForEveryoneLabel: 'messenger.deleteForAllParticipants',
        });
    }
});

it('never offers global deletion based on a missing identity or a different chat', () => {
    const chat = { ...baseChat, type: 'direct' as const };
    for (const viewer of [null, 'outsider']) {
        expect(getMessageMenuActions(chat, viewer, incoming, key => key).deleteForEveryoneLabel).toBeUndefined();
    }
    expect(getMessageMenuActions({ ...chat, id: 'other' }, 'viewer', incoming, key => key).deleteForEveryoneLabel)
        .toBeUndefined();
});
