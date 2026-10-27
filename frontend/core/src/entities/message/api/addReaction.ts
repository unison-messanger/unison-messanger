import type { MessageReaction } from '../model/types';
import { chatRequest } from '@/shared/api';

type ApiReaction = {
    message_id: string;
    user_id: string;
    reaction: string;
    created_at: string;
};

export async function addReaction(
    chatId: string,
    messageId: string,
    reaction: string,
): Promise<MessageReaction> {
    const result = await chatRequest<ApiReaction>(
        `/v1/rooms/${encodeURIComponent(chatId)}/reactions`,
        {
            method: 'POST',
            body: {
                message_id: messageId,
                reaction,
            },
        },
    );

    return {
        messageId: result.message_id,
        userId: result.user_id,
        reaction: result.reaction,
        createdAt: result.created_at,
    };
}
