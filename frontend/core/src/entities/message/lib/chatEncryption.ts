import { getAccessToken } from 'auth/client';
import { resolveUserPreview } from '@/entities/user/model/userPreview';
import { getUserIdFromAccessToken } from '@/entities/user/model/getUserIdFromAccessToken';
import { chatRequest } from '@/shared/api';
import type { Message, MessageAttachment, MessageKind } from '../model/types';
import {
    decodeBase64Url, decryptEnvelope, encryptEnvelope, fingerprint, readEnvelope, type FileEncryption,
} from './encryptionProtocol';
import { localDevice, rememberDeviceIds, trustedDeviceIds } from './encryptionStorage';

type DirectoryKey = { user_id: string; key_id: string; public_key: string };
type KeyDirectory = { member_ids: string[]; keys: DirectoryKey[]; historical_keys?: DirectoryKey[] };

export type EncryptedAttachment = {
    mediaKey: string;
    kind: Exclude<MessageKind, 'text'>;
    mimeType: string;
    sizeBytes: number;
    fileName?: string;
    width?: number;
    height?: number;
    durationMs?: number;
    encryption: FileEncryption;
};

const registrations = new Map<string, Promise<void>>();
const historyDirectories = new Map<string, Promise<KeyDirectory>>();

async function requestDirectory(chatId: string, viewerId: string) {
    activeEncryptionUser(viewerId);
    const directory = await chatRequest<KeyDirectory>(`/v1/rooms/${encodeURIComponent(chatId)}/encryption-keys`);
    activeEncryptionUser(viewerId);
    return directory;
}

function historyDirectory(chatId: string, viewerId: string) {
    const cacheKey = JSON.stringify([chatId, viewerId]);
    const pending = historyDirectories.get(cacheKey);
    if (pending) return pending;
    const request = requestDirectory(chatId, viewerId).finally(() => historyDirectories.delete(cacheKey));
    historyDirectories.set(cacheKey, request);
    return request;
}

export function activeEncryptionUser(expectedUserId?: string): string {
    const token = getAccessToken();
    const userId = token && getUserIdFromAccessToken(token);
    if (!userId) throw new Error('Sign in again to use encrypted chat');
    if (expectedUserId !== undefined && userId !== expectedUserId) throw new Error('The active account changed');
    return userId;
}

export function registerChatEncryptionDevice(userId: string): Promise<void> {
    const pending = registrations.get(userId);
    if (pending) return pending;
    const registration = localDevice(userId).then(async (device) => {
        activeEncryptionUser(userId);
        await chatRequest<void>(`/v1/encryption/keys/${device.keyId}`, {
            method: 'PUT',
            body: { public_key: device.publicKey },
        });
        await rememberDeviceIds(userId, userId, [device.keyId], false);
    }).catch((error: unknown) => {
        registrations.delete(userId);
        throw error;
    });
    registrations.set(userId, registration);
    return registration;
}

export async function chatEncryptionFingerprint(userId: string) {
    return (await localDevice(userId)).keyId;
}

type ApproveDeviceKeys = (userId: string, fingerprints: string[]) => boolean | Promise<boolean>;

async function promptDeviceKeyApproval(userId: string, fingerprints: string[]) {
    const user = await resolveUserPreview(userId);
    const russian = document.documentElement.lang.startsWith('ru');
    const name = user.name.replace(/[\r\n]/g, ' ');
    const title = russian ? `Новые ключи шифрования: ${name}` : `New encryption keys: ${name}`;
    const hint = russian
        ? 'Сверьте отпечатки с пользователем по доверенному каналу перед подтверждением.'
        : 'Compare these fingerprints with the participant through a trusted channel before approving.';
    return window.confirm([title, hint, ...fingerprints].join('\n'));
}

async function trustForSending(viewerId: string, userId: string, keys: DirectoryKey[], approve: ApproveDeviceKeys) {
    if (!keys.length) throw new Error('All chat participants must sign in before encrypted messages can be sent');
    const ids = await Promise.all(keys.map(async ({ key_id, public_key }) => {
        if (await fingerprint(public_key) !== key_id) throw new Error('A chat encryption key could not be verified');
        return key_id;
    }));
    const trusted = await rememberDeviceIds(viewerId, userId, ids, true);
    const newDevices = ids.filter(id => !trusted.includes(id));
    if (!newDevices.length) return 0;
    if (!await approve(userId, newDevices)) return null;
    activeEncryptionUser(viewerId);
    await rememberDeviceIds(viewerId, userId, newDevices, false);
    return newDevices.length;
}

export async function approveChatDeviceChanges(
    chatId: string, viewerId: string, approve: ApproveDeviceKeys,
): Promise<number | null> {
    const directory = await requestDirectory(chatId, viewerId);
    let count = 0;
    for (const userId of new Set(directory.member_ids)) {
        const keys = directory.keys.filter(key => key.user_id === userId);
        if (keys.length === 0) continue;
        const approved = await trustForSending(viewerId, userId, keys, approve);
        if (approved === null) return null;
        count += approved;
    }
    return count;
}

export async function encryptChatContent(
    chatId: string, viewerId: string, content: string, attachments: EncryptedAttachment[] = [],
): Promise<string> {
    await registerChatEncryptionDevice(viewerId);
    const directory = await requestDirectory(chatId, viewerId);
    const device = await localDevice(viewerId);
    if (!directory.member_ids.includes(viewerId) ||
        !directory.keys.some(key => key.user_id === viewerId && key.key_id === device.keyId)) {
        throw new Error('Your device is missing from the chat encryption directory');
    }

    const members = new Set(directory.member_ids);
    const recipientKeys = directory.keys.filter(key => members.has(key.user_id));
    for (const userId of members) {
        const keys = recipientKeys.filter(key => key.user_id === userId);
        if (await trustForSending(viewerId, userId, keys, promptDeviceKeyApproval) === null) {
            throw new Error('Chat encryption key approval is required');
        }
    }

    const encrypted = await encryptEnvelope(chatId, viewerId, device, recipientKeys.map(({ key_id, public_key }) => ({
        keyId: key_id, publicKey: public_key,
    })), { content, attachments });
    activeEncryptionUser(viewerId);
    return encrypted;
}

async function verifySender(
    chatId: string, viewerId: string, senderId: string, keyId: string, publicKey: string,
) {
    if (await fingerprint(publicKey) !== keyId) throw new Error('Invalid sender key');
    const known = await trustedDeviceIds(viewerId, senderId);
    if (known?.includes(keyId)) return;
    if (known?.length) throw new Error('Unknown sender key');
    const directory = await historyDirectory(chatId, viewerId);
    const knownKeys = [...directory.keys, ...(directory.historical_keys ?? [])].filter(key => key.user_id === senderId);
    if (!knownKeys.some(key => key.key_id === keyId && key.public_key === publicKey)) {
        throw new Error('Unknown sender key');
    }
    const accepted = await rememberDeviceIds(viewerId, senderId, knownKeys.map(key => key.key_id), true);
    if (!accepted.includes(keyId)) throw new Error('Unknown sender key');
}

function validFileEncryption(encryption?: FileEncryption) {
    if (typeof encryption?.key !== 'string' || typeof encryption.iv !== 'string') return false;
    try {
        return decodeBase64Url(encryption.key).length === 32 && decodeBase64Url(encryption.iv).length === 12;
    } catch {
        return false;
    }
}

function isEncryptedAttachment(value: unknown): value is EncryptedAttachment {
    if (!value || typeof value !== 'object') return false;
    const attachment = value as EncryptedAttachment;
    return typeof attachment.mediaKey === 'string' &&
        ['image', 'video', 'voice', 'file'].includes(attachment.kind) &&
        typeof attachment.mimeType === 'string' &&
        (attachment.fileName === undefined || typeof attachment.fileName === 'string') &&
        [attachment.width, attachment.height, attachment.durationMs].every(value =>
            value === undefined || (Number.isSafeInteger(value) && value >= 0)) &&
        Number.isSafeInteger(attachment.sizeBytes) && attachment.sizeBytes > 0 &&
        validFileEncryption(attachment.encryption);
}

async function decryptPayload(chatId: string, viewerId: string, senderId: string, encrypted: string) {
    const envelope = readEnvelope(encrypted);
    const device = await localDevice(viewerId);
    if (viewerId !== senderId || envelope.senderKeyId !== device.keyId) {
        await verifySender(chatId, viewerId, senderId, envelope.senderKeyId, envelope.senderPublicKey);
    } else if (device.publicKey !== envelope.senderPublicKey) {
        throw new Error('Invalid local sender key');
    }
    const payload = await decryptEnvelope(chatId, senderId, device, envelope) as {
        content?: unknown; attachments?: unknown[];
    };
    if (typeof payload.content !== 'string' || !Array.isArray(payload.attachments)) {
        throw new Error('Invalid encrypted payload');
    }
    return { content: payload.content, attachments: payload.attachments.filter(isEncryptedAttachment) };
}

export async function decryptChatPreview(chatId: string, viewerId: string, senderId: string, encrypted: string) {
    try {
        return (await decryptPayload(chatId, viewerId, senderId, encrypted)).content;
    } catch {
        return null;
    }
}

function restoreAttachment(attachment: MessageAttachment, metadata: EncryptedAttachment): MessageAttachment {
    return {
        ...attachment,
        kind: metadata.kind,
        mimeType: metadata.mimeType,
        sizeBytes: metadata.sizeBytes,
        fileName: metadata.fileName,
        durationMs: metadata.durationMs,
        width: metadata.width,
        height: metadata.height,
        encryption: metadata.encryption,
    };
}

export async function decryptChatMessage(
    chatId: string, viewerId: string | null, message: Message, encryptedContent?: string,
): Promise<Message> {
    if (!encryptedContent) return message;
    const unavailable = { ...message, content: '', attachments: [], decryptionUnavailable: true };
    if (!viewerId) return unavailable;
    try {
        const payload = await decryptPayload(chatId, viewerId, message.senderId, encryptedContent);
        const metadata = new Map(payload.attachments.map(item => [item.mediaKey, item]));
        const attachments = message.attachments.flatMap(attachment => {
            const details = metadata.get(attachment.mediaKey);
            // AES-GCM appends a 16-byte authentication tag to the original file.
            return details && attachment.sizeBytes === details.sizeBytes + 16
                ? [restoreAttachment(attachment, details)] : [];
        });
        if (!attachments.length && !payload.content) return unavailable;
        return {
            ...message,
            content: payload.content,
            attachments,
            kind: attachments[0]?.kind ?? message.kind,
        };
    } catch {
        return unavailable;
    }
}
