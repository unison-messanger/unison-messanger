import { activeEncryptionUser, encryptChatContent, type EncryptedAttachment } from '../lib/chatEncryption';
import { chatRequest } from '@/shared/api';

export type SendAttachmentInput = EncryptedAttachment;

type ApiCreatedMessage = { id: string };

export async function sendMessage(chatId: string, content: string): Promise<{ id: string }> {
    const encryptedContent = await encryptChatContent(chatId, activeEncryptionUser(), content);
    const result = await chatRequest<ApiCreatedMessage>(
        `/v1/rooms/${encodeURIComponent(chatId)}/messages`,
        {
            method: 'POST',
            body: {
                client_id: crypto.randomUUID(),
                content: '',
                encrypted_content: encryptedContent,
                kind: 'text',
            },
        },
    );
    return { id: result.id };
}

export async function sendMediaMessage(
    chatId: string,
    attachments: SendAttachmentInput[],
    content = '',
): Promise<{ id: string }> {
    const encryptedContent = await encryptChatContent(chatId, activeEncryptionUser(), content, attachments);
    const result = await chatRequest<ApiCreatedMessage>(
        `/v1/rooms/${encodeURIComponent(chatId)}/messages`,
        {
            method: 'POST',
            body: {
                client_id: crypto.randomUUID(),
                content: '',
                encrypted_content: encryptedContent,
                kind: 'file',
                attachments: attachments.map(attachment => ({
                    kind: 'file',
                    media_key: attachment.mediaKey,
                    mime_type: 'application/octet-stream',
                    size_bytes: attachment.sizeBytes + 16,
                    file_name: 'encrypted.bin',
                })),
            },
        },
    );
    return { id: result.id };
}
