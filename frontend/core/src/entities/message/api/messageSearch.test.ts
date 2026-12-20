import { afterEach, expect, it, vi } from 'vitest';
import { chatRequest } from '@/shared/api';
import { getMessageContext, getMessageSearchStats, listMessagePage } from './listMessages';

vi.mock('@/shared/api', () => ({ chatRequest: vi.fn() }));
vi.mock('../lib/chatEncryption', () => ({
    activeEncryptionUser: vi.fn(() => 'alice'),
    decryptChatMessage: vi.fn(async (_room, _user, message) => message),
    decryptChatPreview: vi.fn(),
}));
afterEach(() => vi.clearAllMocks());

it('fetches a room total without requesting or transferring the message history', async () => {
    const stats = { total: 23548, first_message_at: '2025-01-01T00:00:00Z' };
    vi.mocked(chatRequest).mockResolvedValueOnce(stats);
    const signal = new AbortController().signal;
    expect(await getMessageSearchStats('room', signal)).toEqual(stats);
    expect(chatRequest).toHaveBeenCalledExactlyOnceWith('/v1/rooms/room/messages/stats', { signal });
});

it('preserves date timezone boundaries and reuses the bounded context returned by the server', async () => {
    const at = '2026-12-01T21:00:00.000Z';
    vi.mocked(chatRequest).mockResolvedValueOnce({ anchor_id: 'older', items: [
        { id: 'newer', sender_id: 'bob', content: 'After', kind: 'text', created_at: '2026-12-02T10:00:00Z' },
        { id: 'older', sender_id: 'alice', content: 'Before', kind: 'text', created_at: '2026-12-02T09:00:00Z' },
    ] });
    const page = await getMessageContext('room', { at });
    expect(page.anchorId).toBe('older');
    expect(page.messages.map(message => message.id)).toEqual(['older', 'newer']);
    expect(page.messages[0].isMine).toBe(true);
    expect(chatRequest).toHaveBeenCalledExactlyOnceWith(`/v1/rooms/room/messages/context?at=${encodeURIComponent(at)}`, { signal: undefined });
});

it('passes cancellation to history paging and message jumps', async () => {
    const signal = new AbortController().signal;
    vi.mocked(chatRequest).mockResolvedValueOnce({ items: [] }).mockResolvedValueOnce({ items: [], anchor_id: 'm' });
    await listMessagePage('room', 'next', signal);
    await getMessageContext('room', { messageId: 'm' }, signal);
    expect(vi.mocked(chatRequest).mock.calls.every(([, options]) => options?.signal === signal)).toBe(true);
});
