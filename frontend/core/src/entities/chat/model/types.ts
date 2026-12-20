export interface ChatPreview {
    id: string;
    title: string;
    avatarUrl: string | null;
    lastMessage: string;
    lastMessageDecryptionUnavailable?: boolean;
    lastMessageKind?: string;
    lastMessageAt: string;
    lastMessageExpiresAt?: string;
    unreadCount: number;
    lastReadAt: string | null;
    peerLastReadAt: string | null;
}

export type ChatMemberRole = 'owner' | 'admin' | 'member';

export interface ChatMember {
    userId: string;
    role: ChatMemberRole;
}

export interface Chat extends ChatPreview {
    type?: 'direct' | 'group';
    createdBy?: string;
    peerUserId: string;
    peerUsername: string | null;
    peerStatus?: string;
    memberIds: string[];
    members?: ChatMember[];
    messageTtlSeconds?: number;
}
