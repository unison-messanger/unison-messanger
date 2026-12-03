import { expect, it } from 'vitest';
import {
    createDeviceKey, decodeBase64Url, decryptEnvelope, decryptFile,
    encodeBase64Url, encryptEnvelope, encryptFile, readEnvelope,
} from './encryptionProtocol';

it('decrypts a message on each enrolled device and binds it to its room and sender', async () => {
    const alice = await createDeviceKey();
    const bob = await createDeviceKey();
    const outsider = await createDeviceKey();
    expect(alice.privateKey.extractable).toBe(false);
    const payload = { content: 'Текст доступен только участникам', attachments: [] };
    const encoded = await encryptEnvelope('room-1', 'alice', alice, [alice, bob], payload);
    const envelope = readEnvelope(encoded);
    expect(new TextDecoder().decode(decodeBase64Url(encoded))).not.toContain(payload.content);
    await expect(decryptEnvelope('room-1', 'alice', bob, envelope)).resolves.toEqual(payload);
    await expect(decryptEnvelope('room-1', 'alice', alice, envelope)).resolves.toEqual(payload);
    await expect(decryptEnvelope('room-1', 'alice', outsider, envelope)).rejects.toThrow();
    await expect(decryptEnvelope('room-2', 'alice', bob, envelope)).rejects.toThrow();
    await expect(decryptEnvelope('room-1', 'bob', bob, envelope)).rejects.toThrow();

    const changed = decodeBase64Url(envelope.data);
    changed[0] ^= 1;
    await expect(decryptEnvelope('room-1', 'alice', bob, {
        ...envelope, data: encodeBase64Url(changed),
    })).rejects.toThrow();
});

it('requires the room and private attachment metadata to recover an uploaded file', async () => {
    const source = new Blob(['A private attachment'], { type: 'text/plain' });
    const { blob, encryption } = await encryptFile('room-1', source);
    expect(blob.type).toBe('application/octet-stream');
    expect(blob.size).toBe(source.size + 16);
    expect(await blob.text()).not.toContain(await source.text());
    const restored = await decryptFile('room-1', blob, encryption, source.type);
    expect(restored.type).toBe(source.type);
    expect(await restored.text()).toBe(await source.text());
    await expect(decryptFile('room-2', blob, encryption, source.type)).rejects.toThrow();
});
