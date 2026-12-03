import type { EncryptedAttachment } from '../lib/chatEncryption';
import { encryptFile } from '../lib/encryptionProtocol';
import { ApiError } from '@/shared/api';
import { getAccessToken } from 'auth/client';
import { getChatApiBaseUrl } from '@/shared/config';

type UploadResponse = { media_key: string };

const maxFileBytes = 32 * 1024 * 1024 - 16;
const allowedImageTypes = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif']);
const allowedVideoTypes = new Set(['video/mp4', 'video/webm', 'video/quicktime']);

export async function uploadChatMedia(
    chatId: string,
    file: File,
    kind: EncryptedAttachment['kind'],
    meta?: { width?: number; height?: number; durationMs?: number },
): Promise<EncryptedAttachment> {
    if (!file.size || file.size > maxFileBytes) throw new Error('File size must be between 1 byte and 32 MiB');
    if ((kind === 'image' && !allowedImageTypes.has(file.type)) ||
        (kind === 'video' && !allowedVideoTypes.has(file.type))) {
        throw new Error('Unsupported media format');
    }
    const token = getAccessToken();
    if (!token) throw new Error('Sign in again to upload files');
    const { blob, encryption } = await encryptFile(chatId, file);
    if (token !== getAccessToken()) throw new Error('The active session changed');

    const form = new FormData();
    form.append('file', blob, 'encrypted.bin');
    form.append('kind', 'file');
    form.append('encrypted', 'true');

    const response = await fetch(
        `${getChatApiBaseUrl()}/v1/rooms/${encodeURIComponent(chatId)}/media`,
        {
            method: 'POST',
            headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
            body: form,
        },
    );

    if (!response.ok) {
        const error = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new ApiError(response.status, error?.error ?? 'Upload failed');
    }

    const payload = (await response.json()) as UploadResponse;
    return {
        mediaKey: payload.media_key,
        kind,
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
        fileName: file.name,
        width: meta?.width,
        height: meta?.height,
        durationMs: meta?.durationMs,
        encryption,
    };
}
