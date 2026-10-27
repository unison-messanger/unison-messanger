export interface PeerPresence {
    online: boolean;
    lastSeen: string | null;
    isTyping: boolean;
}

export interface PresenceUserPayload {
    user_id?: string;
    online?: boolean;
    last_seen?: string;
}

export interface ReactionMenuPosition {
    left: number;
    top: number;
    width: number;
    height: number;
}

export interface ChatWsPayload {
    type?: string;
    data?: {
        room_id?: string;
        sender_id?: string;
        message_id?: string;
        users?: PresenceUserPayload[];
        user_id?: string;
        online?: boolean;
        last_seen?: string;
        is_typing?: boolean;
        read_at?: string;
        reaction?: string;
        created_at?: string;
    };
}
