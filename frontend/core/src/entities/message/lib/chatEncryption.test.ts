import { expect, it } from 'vitest';
import type { Message } from '../model/types';
import { decryptChatMessage } from './chatEncryption';

it('keeps unavailable encrypted content and attachment metadata out of presentation', async () => {
    const message: Message = {
        id: 'message', chatId: 'chat', senderId: 'sender', content: 'transport placeholder',
        kind: 'file', attachments: [
            { id: 'attachment', mediaKey: 'key', kind: 'file', mimeType: 'application/octet-stream', sizeBytes: 32, sortOrder: 0 },
        ],
        reactions: [], replyTo: null, createdAt: '', isMine: false, isRead: false,
    };

    await expect(decryptChatMessage('chat', 'viewer', message, '!!')).resolves.toMatchObject({
        content: '', attachments: [], decryptionUnavailable: true,
    });
    await expect(decryptChatMessage('chat', null, message, 'unreadable')).resolves.toMatchObject({
        content: '', attachments: [], decryptionUnavailable: true,
    });
    await expect(decryptChatMessage('chat', 'viewer', message)).resolves.toBe(message);
});
