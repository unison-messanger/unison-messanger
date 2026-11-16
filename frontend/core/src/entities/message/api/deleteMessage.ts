import { chatRequest } from '@/shared/api';
import type { DeleteMessageScope } from '../model/types';

export async function deleteMessage(
    chatId: string,
    messageId: string,
    scope: DeleteMessageScope,
): Promise<void> {
    await chatRequest<void>(
        `/v1/rooms/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(messageId)}`,
        { method: 'DELETE', body: { scope } },
    );
}
