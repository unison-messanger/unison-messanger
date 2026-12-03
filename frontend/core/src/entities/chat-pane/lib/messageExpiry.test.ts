import { afterEach, expect, it, vi } from 'vitest';
import type { Message } from '@/entities/message';
import { getExpiredMessageIds, nextMessageExpiry, removeMessages, scheduleExpiry } from './messageExpiry';

afterEach(() => vi.useRealTimers());

it('removes an expired message and the preview in a reply that outlives it', () => {
    const now = Date.parse('2026-01-01T10:00:00Z');
    const base: Message = {
        id: 'original', chatId: 'chat', senderId: 'sender', content: 'message',
        kind: 'text', attachments: [], reactions: [], replyTo: null,
        createdAt: '2026-01-01T09:59:00Z', expiresAt: '2026-01-01T10:00:00Z',
        isMine: false, isRead: true,
    };
    const reply: Message = {
        ...base, id: 'reply', expiresAt: '2026-01-01T10:01:00Z',
        replyTo: { messageId: base.id, senderId: base.senderId, content: base.content, expiresAt: base.expiresAt },
    };

    expect(nextMessageExpiry([reply])).toBe(now);
    expect(removeMessages([reply], getExpiredMessageIds([reply], now))).toEqual([{ ...reply, replyTo: null }]);
    expect(removeMessages([base, reply], getExpiredMessageIds([base, reply], now))).toEqual([{ ...reply, replyTo: null }]);
});

it('honors expiry times beyond the browser timer limit', () => {
    vi.useFakeTimers();
    vi.setSystemTime('2026-01-01T10:00:00Z');
    const callback = vi.fn();
    const month = 30 * 24 * 60 * 60 * 1000;
    const cancel = scheduleExpiry(Date.now() + month, callback);

    vi.advanceTimersByTime(month - 1);
    expect(callback).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(callback).toHaveBeenCalledTimes(1);
    cancel();
});
