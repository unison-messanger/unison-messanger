export interface ChatPreview {
    id: string;
    title: string;
    avatarUrl: string | null;
    lastMessage: string;
    lastMessageKind?: string;
    lastMessageAt: string;
    unreadCount: number;
    lastReadAt: string | null;
    peerLastReadAt: string | null;
}

export interface Chat extends ChatPreview {
    type?: 'direct' | 'group';
    peerUserId: string;
    peerUsername: string | null;
    memberIds: string[];
}
