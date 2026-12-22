import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UserProfile } from '@/entities/user';
import type { Message } from '@/entities/message';
import { apiRequest } from '@/shared/api';
import { isSavedContact, profileAttachments, profileAvatars } from './peerProfileData';

vi.mock('@/shared/api', () => ({ apiRequest: vi.fn() }));

describe('profile avatar history', () => {
    it('keeps the active photo first and orders the remaining unique photos newest first', () => {
        const profile = { avatar: '/current.jpg', avatars: [
            { id: 'old', url: '/old.jpg', createdAt: '2026-01-01' },
            { id: 'new', url: '/new.jpg', createdAt: '2026-12-01' },
            { id: 'active', url: '/current.jpg', createdAt: '2026-06-01' },
            { id: 'duplicate', url: '/old.jpg', createdAt: '2026-01-01' },
        ] } as UserProfile;
        expect(profileAvatars(profile).map(photo => photo.src)).toEqual(['/current.jpg', '/new.jpg', '/old.jpg']);
    });

    it('uses the chat photo during loading and does not restore an avatar removed from the profile', () => {
        expect(profileAvatars(null, '/stale.jpg')).toEqual([{ id: 'current', src: '/stale.jpg' }]);
        expect(profileAvatars({ avatar: '', avatars: [] } as unknown as UserProfile, '/stale.jpg')).toEqual([]);
    });
});

describe('profile shared attachments', () => {
    const message = (id: string, extra: Partial<Message> = {}): Message => ({
        id, chatId: 'room', senderId: 'peer', content: '', kind: 'image', createdAt: '2026-12-01',
        attachments: [{ id: `${id}-photo`, kind: 'image', mediaKey: id, mimeType: 'image/jpeg', sizeBytes: 10, sortOrder: 0 }],
        reactions: [], replyTo: null, isMine: false, isRead: true, ...extra,
    });

    it('excludes expired messages and attachments with unavailable message data', () => {
        const items = [message('visible'), message('expired', { expiresAt: '2026-12-19' }),
            message('unavailable', { decryptionUnavailable: true }), message('future', { expiresAt: '2026-12-21' })];
        expect(profileAttachments(items, Date.parse('2026-12-20')).map(item => item.attachment.id))
            .toEqual(['visible-photo', 'future-photo']);
    });

    it('shows recent attachments first without changing the order of the chat history', () => {
        const items = [message('old'), message('recent', { createdAt: '2026-12-20' })];
        expect(profileAttachments(items).map(item => item.messageId)).toEqual(['recent', 'old']);
        expect(items.map(item => item.id)).toEqual(['old', 'recent']);
    });
});

describe('saved contact lookup', () => {
    beforeEach(() => vi.mocked(apiRequest).mockReset());

    it('continues past an empty filtered page and checks the next page', async () => {
        vi.mocked(apiRequest).mockResolvedValueOnce({ items: [], nextCursor: 'next/id' })
            .mockResolvedValueOnce({ items: [{ id: 'peer' }], nextCursor: 'unused' });
        const controller = new AbortController();
        expect(await isSavedContact('peer', controller.signal)).toBe(true);
        expect(apiRequest).toHaveBeenLastCalledWith('/users/me/contacts?cursor=next%2Fid', { signal: controller.signal });
        expect(apiRequest).toHaveBeenCalledTimes(2);
    });

    it('does not label the contact as absent when fetching a later page fails', async () => {
        vi.mocked(apiRequest).mockResolvedValueOnce({ items: [{ id: 'another' }], nextCursor: 'next' })
            .mockRejectedValueOnce(new Error('Network failed'));
        await expect(isSavedContact('peer')).rejects.toThrow('Network failed');
    });

    it('finishes at the end of the contact list and stops a repeated cursor', async () => {
        vi.mocked(apiRequest).mockResolvedValueOnce({ items: [], nextCursor: '' });
        expect(await isSavedContact('peer')).toBe(false);
        vi.mocked(apiRequest).mockResolvedValue({ items: [], nextCursor: 'repeat' });
        await expect(isSavedContact('peer')).rejects.toThrow('Repeated contact cursor');
    });
});
