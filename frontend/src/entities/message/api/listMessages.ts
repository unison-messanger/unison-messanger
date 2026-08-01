import type {
    Message,
    MessageAttachment,
    MessageKind,
    MessageReaction,
    MessageReplyTo,
} from '../model/types';
import { getUserIdFromAccessToken } from '@/entities/user/model/getUserIdFromAccessToken';
import { chatRequest } from '@/shared/api';
import { getAccessToken } from '@/shared/auth/accessToken';

type ApiAttachment = {
    id: string;
    kind: string;
    media_key: string;
    url?: string | null;
    mime_type: string;
    size_bytes: number;
    file_name?: string | null;
    duration_ms?: number | null;
    width?: number | null;
    height?: number | null;
    sort_order: number;
};

type ApiReaction = {
    message_id: string;
    user_id: string;
    reaction: string;
    created_at: string;
};

type ApiReplyTo = {
    message_id: string;
    sender_id: string;
    content: string;
};

type ApiMessage = {
    id: string;
    sender_id: string;
    content: string;
    kind: string;
    attachments?: ApiAttachment[];
    reactions?: ApiReaction[];
    reply_to?: ApiReplyTo | null;
    created_at: string;
};

function mapAttachment(attachment: ApiAttachment): MessageAttachment {
    return {
        id: attachment.id,
        kind: normalizeKind(attachment.kind),
        mediaKey: attachment.media_key,
        url: attachment.url ?? undefined,
        mimeType: attachment.mime_type,
        sizeBytes: attachment.size_bytes,
        fileName: attachment.file_name ?? undefined,
        durationMs: attachment.duration_ms ?? undefined,
        width: attachment.width ?? undefined,
        height: attachment.height ?? undefined,
        sortOrder: attachment.sort_order,
    };
}

function mapReaction(reaction: ApiReaction): MessageReaction {
    return {
        messageId: reaction.message_id,
        userId: reaction.user_id,
        reaction: reaction.reaction,
        createdAt: reaction.created_at,
    };
}

function mapReplyTo(replyTo: ApiReplyTo): MessageReplyTo {
    return {
        messageId: replyTo.message_id,
        senderId: replyTo.sender_id,
        content: replyTo.content,
    };
}

function normalizeKind(kind: string): MessageKind {
    switch (kind) {
        case 'image':
        case 'video':
        case 'file':
        case 'voice':
            return kind;
        default:
            return 'text';
    }
}

export async function listMessages(chatId: string): Promise<Message[]> {
    const page = await chatRequest<{ items: ApiMessage[] }>(
        `/v1/rooms/${encodeURIComponent(chatId)}/messages?limit=100`,
    );
    const token = getAccessToken();
    const ownUserId = token ? getUserIdFromAccessToken(token) : null;
    return page.items
        .map((message) => ({
            id: message.id,
            chatId,
            senderId: message.sender_id,
            content: message.content,
            kind: normalizeKind(message.kind),
            attachments: (message.attachments ?? []).map(mapAttachment),
            reactions: (message.reactions ?? []).map(mapReaction),
            replyTo: message.reply_to ? mapReplyTo(message.reply_to) : null,
            createdAt: message.created_at,
            isMine: message.sender_id === ownUserId,
            isRead: false,
        }))
        .reverse();
}
