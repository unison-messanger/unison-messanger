import { beforeEach, expect, it, vi } from 'vitest';
vi.mock('@/shared/api', () => ({ apiRequest: vi.fn() }));
import { apiRequest } from '@/shared/api';
import { listAllContacts } from './contacts';
const request = vi.mocked(apiRequest);
beforeEach(() => request.mockReset());
it('loads every page including an empty filtered page, and deduplicates users', async () => {
    request.mockResolvedValueOnce({ items: [{ id: 'alice' }], nextCursor: 'one' })
        .mockResolvedValueOnce({ items: [], nextCursor: 'two' })
        .mockResolvedValueOnce({ items: [{ id: 'alice' }, { id: 'bob' }], nextCursor: '' });
    expect((await listAllContacts()).map(user => user.id)).toEqual(['alice', 'bob']);
    expect(request.mock.calls.map(call => call[0])).toEqual(['/users/me/contacts', '/users/me/contacts?cursor=one', '/users/me/contacts?cursor=two']);
});
it('fails rather than presenting a partial list when pagination fails', async () => {
    request.mockResolvedValueOnce({ items: [{ id: 'alice' }], nextCursor: 'one' }).mockRejectedValueOnce(new Error('offline'));
    await expect(listAllContacts()).rejects.toThrow('offline');
});
it('stops repeated cursors', async () => {
    request.mockResolvedValue({ items: [], nextCursor: 'same' });
    await expect(listAllContacts()).rejects.toThrow('Repeated contact cursor');
    expect(request).toHaveBeenCalledTimes(2);
});
