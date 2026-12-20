import { chatRequest } from '@/shared/api';
import { activeEncryptionUser, encryptChatContent } from '../lib/chatEncryption';

export async function editMessage(chatId: string, messageId: string, text: string): Promise<void> {
    const content = await encryptChatContent(chatId, activeEncryptionUser(), text);
    await chatRequest(`/v1/rooms/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(messageId)}`, {
        method: 'PATCH',
        body: { encrypted_content: content },
    });
}
