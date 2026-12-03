const ecdh = { name: 'ECDH', namedCurve: 'P-256' };
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });

export type DeviceKey = {
    keyId: string;
    publicKey: string;
    privateKey: CryptoKey;
};

type Recipient = {
    keyId: string;
    publicKey: string;
};

type WrappedKey = {
    keyId: string;
    iv: string;
    key: string;
};

type Envelope = {
    v: 1;
    senderKeyId: string;
    senderPublicKey: string;
    recipients: WrappedKey[];
    iv: string;
    data: string;
};

export type FileEncryption = { key: string; iv: string };

export function encodeBase64Url(bytes: ArrayBuffer | Uint8Array): string {
    const data = new Uint8Array(bytes);
    let binary = '';
    for (let offset = 0; offset < data.length; offset += 8192) {
        binary += String.fromCharCode(...data.subarray(offset, offset + 8192));
    }
    return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export function decodeBase64Url(value: string): Uint8Array<ArrayBuffer> {
    if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error('Invalid base64url');
    return Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), char => char.charCodeAt(0));
}

export async function fingerprint(publicKey: string): Promise<string> {
    return encodeBase64Url(await crypto.subtle.digest('SHA-256', decodeBase64Url(publicKey)));
}

export async function createDeviceKey(): Promise<DeviceKey> {
    const pair = await crypto.subtle.generateKey(ecdh, false, ['deriveBits']);
    const publicKey = encodeBase64Url(await crypto.subtle.exportKey('spki', pair.publicKey));
    return { keyId: await fingerprint(publicKey), publicKey, privateKey: pair.privateKey };
}

function context(...parts: string[]) {
    return encoder.encode(JSON.stringify(['stream-e2ee-v1', ...parts]));
}

// ECDH establishes a symmetric secret for a pair of devices. HKDF ties it to
// this protocol, room and sender/recipient direction before AES-GCM uses it.
async function wrappingKey(privateKey: CryptoKey, publicKey: string, additionalData: Uint8Array<ArrayBuffer>) {
    const remote = await crypto.subtle.importKey('spki', decodeBase64Url(publicKey), ecdh, false, []);
    const secret = await crypto.subtle.deriveBits({ name: 'ECDH', public: remote }, privateKey, 256);
    const hkdfKey = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
        { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: additionalData },
        hkdfKey, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
    );
}

function randomNonce() {
    return crypto.getRandomValues(new Uint8Array(12));
}

function aesKey(bytes: Uint8Array<ArrayBuffer>) {
    return crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function encryptEnvelope(
    roomId: string, senderId: string, device: DeviceKey, recipients: Recipient[], payload: unknown,
): Promise<string> {
    const messageKey = crypto.getRandomValues(new Uint8Array(32));
    const iv = randomNonce();
    const data = await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv, additionalData: context('message', roomId, senderId, device.keyId) },
        await aesKey(messageKey), encoder.encode(JSON.stringify(payload)),
    );
    // Each recipient authenticates the ciphertext digest separately. A
    // recipient that knows the message key cannot replace another device's text.
    const digest = encodeBase64Url(await crypto.subtle.digest('SHA-256', data));
    const wrapped = await Promise.all(recipients.map(async (recipient) => {
        const additionalData = context('key', roomId, senderId, device.keyId, recipient.keyId, digest);
        const key = await wrappingKey(device.privateKey, recipient.publicKey, additionalData);
        const nonce = randomNonce();
        const encryptedKey = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce, additionalData }, key, messageKey);
        return { keyId: recipient.keyId, iv: encodeBase64Url(nonce), key: encodeBase64Url(encryptedKey) };
    }));
    const envelope: Envelope = {
        v: 1, senderKeyId: device.keyId, senderPublicKey: device.publicKey,
        recipients: wrapped, iv: encodeBase64Url(iv), data: encodeBase64Url(data),
    };
    return encodeBase64Url(encoder.encode(JSON.stringify(envelope)));
}

export function readEnvelope(encoded: string): Envelope {
    const envelope = JSON.parse(decoder.decode(decodeBase64Url(encoded))) as Envelope;
    if (envelope.v !== 1 || !Array.isArray(envelope.recipients)) throw new Error('Unsupported encrypted message');
    return envelope;
}

export async function decryptEnvelope(roomId: string, senderId: string, device: DeviceKey, envelope: Envelope): Promise<unknown> {
    const wrap = envelope.recipients.find(recipient => recipient.keyId === device.keyId);
    if (!wrap) throw new Error('Message is unavailable on this device');
    const data = decodeBase64Url(envelope.data);
    const digest = encodeBase64Url(await crypto.subtle.digest('SHA-256', data));
    const additionalData = context('key', roomId, senderId, envelope.senderKeyId, device.keyId, digest);
    const key = await wrappingKey(device.privateKey, envelope.senderPublicKey, additionalData);
    const messageKey = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: decodeBase64Url(wrap.iv), additionalData }, key, decodeBase64Url(wrap.key),
    );
    const plaintext = await crypto.subtle.decrypt(
        {
            name: 'AES-GCM',
            iv: decodeBase64Url(envelope.iv),
            additionalData: context('message', roomId, senderId, envelope.senderKeyId),
        },
        await aesKey(new Uint8Array(messageKey)), data,
    );
    return JSON.parse(decoder.decode(plaintext)) as unknown;
}

export async function encryptFile(roomId: string, file: Blob) {
    const key = crypto.getRandomValues(new Uint8Array(32));
    const iv = randomNonce();
    const data = await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv, additionalData: context('file', roomId) },
        await aesKey(key), await file.arrayBuffer(),
    );
    return {
        blob: new Blob([data], { type: 'application/octet-stream' }),
        encryption: { key: encodeBase64Url(key), iv: encodeBase64Url(iv) },
    };
}

export async function decryptFile(roomId: string, blob: Blob, encryption: FileEncryption, mimeType: string) {
    const data = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: decodeBase64Url(encryption.iv), additionalData: context('file', roomId) },
        await aesKey(decodeBase64Url(encryption.key)), await blob.arrayBuffer(),
    );
    return new Blob([data], { type: mimeType });
}
