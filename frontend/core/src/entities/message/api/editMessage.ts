import { getAccessToken } from 'auth/client';
import { getUserIdFromAccessToken } from '@/entities/user';
import { chatRequest } from '@/shared/api';
import { encryptChatContent } from '../lib/chatEncryption';

export async function editMessage(chatId: string, messageId: string, text: string): Promise<void> {
    const token = getAccessToken();
    const viewerId = token ? getUserIdFromAccessToken(token) : null;
    if (!viewerId) throw new Error('Chat session expired');
    const content = await encryptChatContent(chatId, viewerId, text);
    await chatRequest(`/v1/rooms/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(messageId)}`, {
        method: 'PATCH',
        body: { encrypted_content: content },
    });
}
