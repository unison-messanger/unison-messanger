import type { MessageKind } from '../model/types';
import { chatRequest } from '@/shared/api';

export type SendAttachmentInput = {
    kind: Exclude<MessageKind, 'text'>;
    mediaKey: string;
    mimeType: string;
    sizeBytes: number;
    fileName?: string;
    durationMs?: number;
    width?: number;
    height?: number;
};

export async function sendMessage(chatId: string, content: string): Promise<void> {
    await chatRequest(`/v1/rooms/${encodeURIComponent(chatId)}/messages`, {
        method: 'POST',
        body: {
            client_id: crypto.randomUUID(),
            content,
            kind: 'text',
        },
    });
}

export async function sendMediaMessage(
    chatId: string,
    kind: Exclude<MessageKind, 'text'>,
    attachments: SendAttachmentInput[],
    content = '',
): Promise<void> {
    await chatRequest(`/v1/rooms/${encodeURIComponent(chatId)}/messages`, {
        method: 'POST',
        body: {
            client_id: crypto.randomUUID(),
            content,
            kind,
            attachments: attachments.map((attachment) => ({
                kind: attachment.kind,
                media_key: attachment.mediaKey,
                mime_type: attachment.mimeType,
                size_bytes: attachment.sizeBytes,
                file_name: attachment.fileName,
                duration_ms: attachment.durationMs,
                width: attachment.width,
                height: attachment.height,
            })),
        },
    });
}
