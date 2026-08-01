import { chatRequest } from '@/shared/api';

export async function removeReaction(
    chatId: string,
    messageId: string,
    reaction: string,
): Promise<void> {
    await chatRequest(
        `/v1/rooms/${encodeURIComponent(chatId)}/reactions`,
        {
            method: 'DELETE',
            body: {
                message_id: messageId,
                reaction,
            },
        },
    );
}
