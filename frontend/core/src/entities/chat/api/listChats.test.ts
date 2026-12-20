import { afterEach, expect, it, vi } from 'vitest';
import { chatRequest } from '@/shared/api';
import { listChats, type RoomResponse } from './listChats';

vi.mock('@/shared/api', () => ({ chatRequest: vi.fn() }));
vi.mock('@/entities/message/lib/chatEncryption', () => ({
    activeEncryptionUser: () => 'alice', decryptChatPreview: vi.fn(),
}));
vi.mock('@/entities/user/api/getUser', () => ({ getUser: vi.fn() }));

afterEach(() => vi.resetAllMocks());

function room(index: number): RoomResponse {
    return {
        id: String(index), name: `Room ${index}`, type: 'group', member_ids: ['alice', 'bob'],
        created_at: '2026-01-01T10:00:00Z', unread_count: 0,
    };
}

it('keeps the original group creator independent of current membership roles', async () => {
    vi.mocked(chatRequest).mockResolvedValueOnce({ items: [{
        ...room(1), created_by: 'bob',
        members: [{ user_id: 'alice', role: 'owner' }, { user_id: 'bob', role: 'member' }],
    }] });
    const [chat] = await listChats();
    expect(chat.createdBy).toBe('bob');
    expect(chat.members?.find(member => member.role === 'owner')?.userId).toBe('alice');
});

it('loads rooms after the default 50 and includes each room only once', async () => {
    const first = Array.from({ length: 50 }, (_, index) => room(index));
    vi.mocked(chatRequest)
        .mockResolvedValueOnce({ items: first, next_cursor: 'a/b+1' })
        .mockResolvedValueOnce({ items: [room(49), room(50)], next_cursor: 'older' })
        .mockResolvedValueOnce({ items: [room(51)] });

    const chats = await listChats();
    expect(chats.map(chat => chat.id)).toEqual(Array.from({ length: 52 }, (_, index) => String(index)));
    expect(vi.mocked(chatRequest).mock.calls.map(([path]) => path)).toEqual([
        '/v1/rooms', '/v1/rooms?cursor=a%2Fb%2B1', '/v1/rooms?cursor=older',
    ]);
});

it('stops loading additional pages when a list refresh is superseded', async () => {
    const controller = new AbortController();
    vi.mocked(chatRequest).mockResolvedValueOnce({ items: [room(0)], next_cursor: 'more' });
    const pending = listChats(controller.signal);
    controller.abort();
    await expect(pending).resolves.toEqual([]);
    expect(chatRequest).toHaveBeenCalledOnce();
});
