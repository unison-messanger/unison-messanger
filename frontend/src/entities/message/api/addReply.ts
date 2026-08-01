import { chatRequest } from '../../../shared/api';
import type { MessageReply } from '../model/types';

type ApiMessageReply = {
    message_id: string;
    reply_id: string;
    created_at: string;
};

export async function addReply(
    chatId: string,
    parentMessageId: string,
    replyMessageId: string,
): Promise<MessageReply> {
    const response = await chatRequest<ApiMessageReply>(
        `/v1/rooms/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(parentMessageId)}/replies`,
        {
            method: 'POST',
            body: {
                message_id: parentMessageId,
                reply_id: replyMessageId,
            },
        },
    );

    return {
        messageId: response.message_id,
        replyId: response.reply_id,
        createdAt: response.created_at,
    };
}
