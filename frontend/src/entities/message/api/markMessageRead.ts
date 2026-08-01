import { chatRequest } from '@/shared/api';

export async function markMessageRead(chatId: string, messageId: string): Promise<void> {
    await chatRequest(`/v1/rooms/${encodeURIComponent(chatId)}/read`, {
        method: 'POST',
        body: { message_id: messageId },
    });
}
