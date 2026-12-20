import { afterEach, expect, it, vi } from 'vitest';
import { getAccessToken } from 'auth/client';
import { chatRequest } from '@/shared/api';
import { listChats } from '@/entities/chat/api/listChats';
import { createDeviceKey, decryptEnvelope, encryptFile, readEnvelope } from '../lib/encryptionProtocol';
import { localDevice, rememberDeviceIds } from '../lib/encryptionStorage';
import { sendMediaMessage, sendMessage } from './sendMessage';
import { editMessage } from './editMessage';
import { listMessagePage } from './listMessages';

vi.mock('auth/client', () => ({ getAccessToken: vi.fn() }));
vi.mock('@/shared/api', () => ({ chatRequest: vi.fn() }));
vi.mock('@/entities/user/api/getUser', () => ({ getUser: vi.fn() }));
vi.mock('../lib/encryptionStorage', () => ({ localDevice: vi.fn(), rememberDeviceIds: vi.fn() }));

afterEach(() => vi.resetAllMocks());

function signIn(userId: string) {
    vi.mocked(getAccessToken).mockReturnValue('header.' + btoa(JSON.stringify({ userId })) + '.signature');
}

it('keeps new text, edits, file names and file keys encrypted in network requests', async () => {
    signIn('alice');
    const alice = await createDeviceKey();
    const bob = await createDeviceKey();
    const directory = {
        member_ids: ['alice', 'bob'],
        keys: [
            { user_id: 'alice', key_id: alice.keyId, public_key: alice.publicKey },
            { user_id: 'bob', key_id: bob.keyId, public_key: bob.publicKey },
        ],
    };
    vi.mocked(localDevice).mockResolvedValue(alice);
    vi.mocked(rememberDeviceIds).mockImplementation(async (_viewer, _sender, ids) => ids);
    vi.mocked(chatRequest)
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce(directory).mockResolvedValueOnce({ id: 'm' })
        .mockResolvedValueOnce(directory).mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce(directory).mockResolvedValueOnce({ id: 'f' });
    const { encryption } = await encryptFile('room', new Blob(['private']));
    const file = {
        kind: 'file' as const, mediaKey: 'key', mimeType: 'text/plain',
        sizeBytes: 7, fileName: 'secret.txt', encryption,
    };
    await sendMessage('room', 'Сообщение');
    await editMessage('room', 'm', 'Правка');
    await sendMediaMessage('room', [file], 'Подпись');

    const calls = vi.mocked(chatRequest).mock.calls;
    for (const secret of ['Сообщение', 'Правка', 'Подпись', file.fileName, file.mimeType, encryption.key, encryption.iv]) {
        expect(JSON.stringify(calls)).not.toContain(secret);
    }
    const writes = calls.filter(([, options]) => options?.method === 'POST' || options?.method === 'PATCH');
    const payloads = await Promise.all(writes.map(([, options]) => {
        const body = options?.body as { encrypted_content: string };
        return decryptEnvelope('room', 'alice', bob, readEnvelope(body.encrypted_content));
    }));
    expect(payloads).toEqual([
        { content: 'Сообщение', attachments: [] },
        { content: 'Правка', attachments: [] },
        { content: 'Подпись', attachments: [file] },
    ]);
});

it('discards pending room and history pages when the signed-in account changes', async () => {
    signIn('alice');
    vi.mocked(chatRequest).mockResolvedValue({ items: [] });
    const history = listMessagePage('room');
    const rooms = listChats();
    signIn('bob');
    await expect(history).rejects.toThrow('The active account changed');
    await expect(rooms).rejects.toThrow('The active account changed');
    expect(localDevice).not.toHaveBeenCalled();
});
