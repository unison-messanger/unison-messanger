import { afterEach, expect, it, vi } from 'vitest';
import type { Message } from '@/entities/message';
import { subscribeChatSocket } from '@/shared/api';
import { decryptChatPreview } from '@/entities/message/lib/chatEncryption';
import { searchHistory, watchHistoryChanges, type HistoryChange } from './historySearch';

vi.mock('auth/client', () => ({ getAccessToken: () => 'header.' + btoa('{"userId":"viewer"}') + '.signature' }));
vi.mock('@/shared/api', () => ({ subscribeChatSocket: vi.fn() }));
vi.mock('@/entities/message/lib/chatEncryption', () => ({ decryptChatPreview: vi.fn() }));

afterEach(() => vi.resetAllMocks());

const original: Message = {
    id: 'm', chatId: 'room', senderId: 'sender', content: 'План работы',
    kind: 'text', attachments: [], reactions: [], replyTo: null,
    createdAt: '2026-01-01T10:00:00Z', isMine: false, isRead: true,
};

it('matches only available, unexpired messages and attachment names locally', () => {
    const expiresAt = '2026-01-01T10:01:00Z';
    const file: Message = {
        ...original, id: 'file', kind: 'file', content: '', attachments: [{
            id: 'a', mediaKey: 'key', kind: 'file', fileName: 'ПЛАН.pdf',
            mimeType: 'application/pdf', sizeBytes: 120, sortOrder: 0,
        }],
    };
    const history = [original, file, { ...original, id: 'expired', expiresAt },
        { ...original, id: 'unavailable', decryptionUnavailable: true }];
    expect(searchHistory(history, ' план ', 'ru', Date.parse(expiresAt))).toEqual([original, file]);
    expect(searchHistory(history, '  ', 'ru')).toEqual([]);
});

it('keeps edits and deletions in sync across loaded and pending history pages', async () => {
    const unsubscribe = vi.fn();
    vi.mocked(subscribeChatSocket).mockReturnValue(unsubscribe);
    const changes: HistoryChange[] = [];
    const stop = watchHistoryChanges('room', change => changes.push(change));
    const receive = vi.mocked(subscribeChatSocket).mock.calls[0][1];
    const history = () => changes.reduce((items, change) => change(items), [original]);
    const edit = (revision: string) => receive(JSON.stringify({
        type: 'message.updated',
        data: { id: 'm', room_id: 'room', sender_id: 'sender', encrypted_content: revision, edited_at: revision },
    }));
    const remove = (roomId: string) => receive(JSON.stringify({
        type: 'message.deleted', data: { room_id: roomId, message_id: 'm' },
    }));
    let finishFirst!: (content: string) => void;
    vi.mocked(decryptChatPreview)
        .mockReturnValueOnce(new Promise(resolve => { finishFirst = resolve; }))
        .mockResolvedValueOnce('Последняя правка')
        .mockResolvedValueOnce('Удалено');

    remove('another-room');
    expect(history()).toEqual([original]);
    edit('first');
    expect(searchHistory(history(), 'План', 'ru')).toEqual([]);
    edit('second');
    await Promise.resolve();
    finishFirst('Устаревшая правка');
    await Promise.resolve();
    expect(history()[0].content).toBe('Последняя правка');
    edit('third');
    remove('room');
    await Promise.resolve();
    expect(history()).toEqual([]);
    stop?.();
    expect(unsubscribe).toHaveBeenCalledOnce();
});
