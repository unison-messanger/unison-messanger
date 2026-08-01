import type { MessageKind } from '../model/types';
import { ApiError } from '@/shared/api';
import { getAccessToken } from '@/shared/auth/accessToken';
import { getChatApiBaseUrl } from '@/shared/config';

export type UploadedMedia = {
    mediaKey: string;
    kind: Exclude<MessageKind, 'text'>;
    mimeType: string;
    sizeBytes: number;
    fileName?: string;
    width?: number;
    height?: number;
    durationMs?: number;
};

type UploadResponse = {
    media_key: string;
    kind: string;
    mime_type: string;
    size_bytes: number;
    file_name?: string | null;
    width?: number | null;
    height?: number | null;
    duration_ms?: number | null;
};

export async function uploadChatMedia(
    chatId: string,
    file: File,
    kind: Exclude<MessageKind, 'text'>,
    meta?: { width?: number; height?: number; durationMs?: number },
): Promise<UploadedMedia> {
    const token = getAccessToken();
    const form = new FormData();
    form.append('file', file, file.name);
    form.append('kind', kind);
    if (meta?.width) {
        form.append('width', String(meta.width));
    }
    if (meta?.height) {
        form.append('height', String(meta.height));
    }
    if (meta?.durationMs) {
        form.append('duration_ms', String(meta.durationMs));
    }

    const response = await fetch(
        `${getChatApiBaseUrl()}/v1/rooms/${encodeURIComponent(chatId)}/media`,
        {
            method: 'POST',
            headers: {
                Accept: 'application/json',
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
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
        kind: kind,
        mimeType: payload.mime_type,
        sizeBytes: payload.size_bytes,
        fileName: payload.file_name ?? file.name,
        width: payload.width ?? meta?.width,
        height: payload.height ?? meta?.height,
        durationMs: payload.duration_ms ?? meta?.durationMs,
    };
}
