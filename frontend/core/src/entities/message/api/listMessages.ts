import { activeEncryptionUser, decryptChatMessage, decryptChatPreview } from '../lib/chatEncryption';
import type {
    Message,
    MessageAttachment,
    MessageKind,
    MessageReaction,
    MessageReplyTo,
} from '../model/types';
import { chatRequest } from '@/shared/api';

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
    encrypted_content?: string;
    expires_at?: string;
};

type ApiMessage = {
    id: string;
    sender_id: string;
    content: string;
    encrypted_content?: string;
    kind: string;
    attachments?: ApiAttachment[];
    reactions?: ApiReaction[];
    reply_to?: ApiReplyTo | null;
    created_at: string;
    expires_at?: string;
    edited_at?: string;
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

async function mapReplyTo(chatId: string, viewerId: string | null, replyTo: ApiReplyTo): Promise<MessageReplyTo> {
    let content: string | null = replyTo.content;
    if (replyTo.encrypted_content) {
        content = viewerId
            ? await decryptChatPreview(chatId, viewerId, replyTo.sender_id, replyTo.encrypted_content)
            : null;
    }
    return {
        messageId: replyTo.message_id,
        senderId: replyTo.sender_id,
        expiresAt: replyTo.expires_at,
        content: content ?? '',
        decryptionUnavailable: content === null,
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

async function mapMessageItems(chatId: string, items: ApiMessage[], ownUserId: string) {
    activeEncryptionUser(ownUserId);
    const messages = await Promise.all(items.map(async (message) => {
        const mapped: Message = {
            id: message.id,
            chatId,
            senderId: message.sender_id,
            content: message.content,
            kind: normalizeKind(message.kind),
            attachments: (message.attachments ?? []).map(mapAttachment),
            reactions: (message.reactions ?? []).map(mapReaction),
            replyTo: message.reply_to ? await mapReplyTo(chatId, ownUserId, message.reply_to) : null,
            createdAt: message.created_at,
            expiresAt: message.expires_at,
            editedAt: message.edited_at,
            isMine: message.sender_id === ownUserId,
            isRead: false,
        };
        return decryptChatMessage(chatId, ownUserId, mapped, message.encrypted_content);
    }));
    activeEncryptionUser(ownUserId);
    return messages.reverse();
}

export async function listMessagePage(chatId: string, cursor?: string, signal?: AbortSignal) {
    const ownUserId = activeEncryptionUser();
    const query = new URLSearchParams({ limit: '100' });
    if (cursor) query.set('cursor', cursor);
    const page = await chatRequest<{ items: ApiMessage[]; next_cursor?: string }>(
        `/v1/rooms/${encodeURIComponent(chatId)}/messages?${query}`, { signal },
    );
    return { messages: await mapMessageItems(chatId, page.items, ownUserId), nextCursor: page.next_cursor ?? null };
}

export interface MessageSearchStats {
    total: number;
    first_message_at?: string;
    last_message_at?: string;
    next_expiry_at?: string;
}

export function getMessageSearchStats(chatId: string, signal?: AbortSignal) {
    return chatRequest<MessageSearchStats>(`/v1/rooms/${encodeURIComponent(chatId)}/messages/stats`, { signal });
}

export async function getMessageContext(chatId: string, anchor: { messageId: string } | { at: string }, signal?: AbortSignal) {
    const ownUserId = activeEncryptionUser();
    const query = new URLSearchParams('messageId' in anchor ? { message_id: anchor.messageId } : { at: anchor.at });
    const result = await chatRequest<{ items: ApiMessage[]; anchor_id: string }>(
        `/v1/rooms/${encodeURIComponent(chatId)}/messages/context?${query}`, { signal },
    );
    return { messages: await mapMessageItems(chatId, result.items, ownUserId), anchorId: result.anchor_id };
}


export async function listMessages(chatId: string): Promise<Message[]> {
    return (await listMessagePage(chatId)).messages;
}
