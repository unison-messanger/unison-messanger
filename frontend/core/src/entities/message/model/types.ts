import type { FileEncryption } from '../lib/encryptionProtocol';

export type MessageKind = 'text' | 'image' | 'video' | 'file' | 'voice';
export type DeleteMessageScope = 'self' | 'everyone';

export interface MessageAttachment {
    id: string;
    kind: MessageKind;
    mediaKey: string;
    url?: string;
    mimeType: string;
    sizeBytes: number;
    fileName?: string;
    durationMs?: number;
    width?: number;
    height?: number;
    sortOrder: number;
    encryption?: FileEncryption;
}

export interface MessageReaction {
    messageId: string;
    userId: string;
    reaction: string;
    createdAt: string;
}

export interface MessageReply {
    messageId: string;
    replyId: string;
    createdAt: string;
}

export interface MessageReplyTo {
    messageId: string;
    senderId: string;
    content: string;
    decryptionUnavailable?: boolean;
    expiresAt?: string;
}

export interface Message {
    id: string;
    chatId: string;
    senderId: string;
    content: string;
    decryptionUnavailable?: boolean;
    kind: MessageKind;
    attachments: MessageAttachment[];
    reactions: MessageReaction[];
    replyTo: MessageReplyTo | null;
    createdAt: string;
    expiresAt?: string;
    editedAt?: string;
    isMine: boolean;
    isRead: boolean;
}
