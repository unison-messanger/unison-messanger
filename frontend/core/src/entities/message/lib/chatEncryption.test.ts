import { expect, it, vi } from 'vitest';
import type { Message } from '../model/types';
import { decryptChatMessage } from './chatEncryption';
import { createDeviceKey, encryptEnvelope, encryptFile } from './encryptionProtocol';
import { localDevice } from './encryptionStorage';

vi.mock('./encryptionStorage', () => ({ localDevice: vi.fn() }));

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

it('ignores malformed encrypted file metadata without losing valid text or attachments', async () => {
    const device = await createDeviceKey();
    vi.mocked(localDevice).mockResolvedValue(device);
    const attachment = {
        id: 'a', mediaKey: 'a', kind: 'file' as const, mimeType: 'application/octet-stream',
        sizeBytes: 32, sortOrder: 0,
    };
    const { encryption } = await encryptFile('chat', new Blob([new Uint8Array(16)]));
    const metadata = { ...attachment, fileName: 'report.pdf', sizeBytes: 16, encryption };
    const invalid = [
        { ...metadata, mediaKey: 'b', fileName: 25 },
        { ...metadata, mediaKey: 'c', encryption: { key: '', iv: '' } },
        { ...metadata, mediaKey: 'd', encryption: { ...encryption, iv: 'abc' } },
        { ...metadata, mediaKey: 'e', sizeBytes: 18 },
    ];
    const encrypted = await encryptEnvelope('chat', 'user', device, [device], {
        content: 'Notes',
        attachments: [metadata, ...invalid],
    });
    const original: Message = {
        id: 'm', chatId: 'chat', senderId: 'user', content: '', kind: 'file',
        attachments: [attachment, ...invalid.map(({ mediaKey }) => ({ ...attachment, id: mediaKey, mediaKey }))],
        reactions: [], replyTo: null, createdAt: '', isMine: true, isRead: true,
    };
    const message = await decryptChatMessage('chat', 'user', original, encrypted);
    expect(message.content).toBe('Notes');
    expect(message.attachments).toEqual([metadata]);

    const broken = await encryptEnvelope('chat', 'user', device, [device], { content: '', attachments: invalid });
    await expect(decryptChatMessage('chat', 'user', original, broken)).resolves.toMatchObject({
        content: '', attachments: [], decryptionUnavailable: true,
    });
});
