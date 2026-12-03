import { useCallback, useEffect, useEffectEvent, useRef } from 'react';
import type { ChatWsPayload, PeerPresence } from '@/entities/chat-pane/model/types';
import { sendMessageRead as sendSocketMessageRead } from '@/entities/chat-pane/lib/sendMessageRead';
import { sendTypingSet as sendSocketTypingSet } from '@/entities/chat-pane/lib/sendTypingSet';
import {
    presenceMapFromUsers,
    toPeerPresence,
} from '@/entities/chat-pane/model/toPeerPresence';
import { getAccessToken } from 'auth/client';
import { getChatWebSocketUrl } from '@/shared/config';

const PEER_TYPING_TIMEOUT_MS = 5000;

interface UseChatSocketProps {
    chatId: string;
    onHistoryChanged: () => void;
    onRoomChanged: (removed: boolean) => void;
    onMessageDeleted: (messageId: string) => void;
    onMessageRead: (readerId: string, readAt: string, messageId?: string) => void;
    onReactionUpdated: (messageId: string, userId: string, reaction: string | null, createdAt: string) => void;
    onPresenceUpdated: (userId: string, presence: PeerPresence) => void;
    onTypingUpdated: (userId: string, isTyping: boolean) => void;
}

export function useChatSocket({
    chatId,
    onHistoryChanged,
    onRoomChanged,
    onMessageDeleted,
    onMessageRead,
    onReactionUpdated,
    onPresenceUpdated,
    onTypingUpdated,
}: UseChatSocketProps) {
    const socketRef = useRef<WebSocket | null>(null);
    const peerTypingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    // Event callbacks stay current without reconnecting on every render.
    const handleHistoryChanged = useEffectEvent(onHistoryChanged);
    const handleRoomChanged = useEffectEvent(onRoomChanged);
    const handleMessageDeleted = useEffectEvent(onMessageDeleted);
    const handleMessageRead = useEffectEvent(onMessageRead);
    const handleReactionUpdated = useEffectEvent(onReactionUpdated);
    const handlePresenceUpdated = useEffectEvent(onPresenceUpdated);
    const handleTypingUpdated = useEffectEvent(onTypingUpdated);

    const clearPeerTypingTimeout = useCallback(() => {
        if (peerTypingTimeoutRef.current) {
            clearTimeout(peerTypingTimeoutRef.current);
            peerTypingTimeoutRef.current = null;
        }
    }, []);

    const sendTypingSet = useCallback((isTyping: boolean) => {
        sendSocketTypingSet(socketRef.current, chatId, isTyping);
    }, [chatId]);

    const sendMessageRead = useCallback((messageId: string) => {
        return sendSocketMessageRead(socketRef.current, chatId, messageId);
    }, [chatId]);

    useEffect(() => {
        const token = getAccessToken();
        if (!token) return;

        const socket = new WebSocket(getChatWebSocketUrl(), ['bearer', token]);
        socketRef.current = socket;

        socket.onmessage = (event) => {
            try {
                const payload = JSON.parse(String(event.data)) as ChatWsPayload;

                if (
                    payload.type === 'reaction.updated' &&
                    payload.data?.room_id === chatId &&
                    payload.data.message_id &&
                    payload.data.user_id
                ) {
                    const messageId = payload.data.message_id;
                    const userId = payload.data.user_id;
                    const reactionValue = payload.data.reaction;
                    const createdAt = payload.data.created_at ?? new Date().toISOString();
                    handleReactionUpdated(messageId, userId, reactionValue ?? null, createdAt);
                    return;
                }

                if (payload.data?.room_id === chatId && payload.type === 'message.created') {
                    clearPeerTypingTimeout();
                    const senderId = payload.data.sender_id;
                    if (senderId) {
                        handleTypingUpdated(senderId, false);
                    }
                    handleHistoryChanged();
                    return;
                }

                if (payload.data?.room_id === chatId &&
                    (payload.type === 'room.updated' || payload.type === 'room.removed')) {
                    handleRoomChanged(payload.type === 'room.removed');
                    return;
                }

                if (
                    payload.type === 'ready' ||
                    ((payload.type === 'reply.updated' || payload.type === 'message.updated') && payload.data?.room_id === chatId)
                ) {
                    handleHistoryChanged();
                    return;
                }

                if (
                    payload.type === 'message.deleted' &&
                    payload.data?.room_id === chatId &&
                    payload.data.message_id
                ) {
                    handleMessageDeleted(payload.data.message_id);
                    return;
                }

                if (
                    payload.type === 'message.read' &&
                    payload.data?.room_id === chatId &&
                    payload.data.user_id &&
                    payload.data.read_at
                ) {
                    const { user_id: readerId, read_at: readAt, message_id: messageId } = payload.data;
                    handleMessageRead(readerId, readAt, messageId);
                    return;
                }

                if (payload.type === 'presence.snapshot' && Array.isArray(payload.data?.users)) {
                    const presenceMap = presenceMapFromUsers(payload.data.users);
                    Object.entries(presenceMap).forEach(([userId, presence]) => {
                        handlePresenceUpdated(userId, presence);
                    });
                    return;
                }

                if (payload.type === 'presence.updated' && payload.data?.user_id) {
                    const presence = toPeerPresence(payload.data);
                    if (!presence) return;
                    const userId = payload.data.user_id;
                    handlePresenceUpdated(userId, presence);
                    return;
                }

                if (
                    payload.type === 'typing.updated' &&
                    payload.data?.room_id === chatId &&
                    payload.data.user_id
                ) {
                    const userId = payload.data.user_id;
                    const isTyping = Boolean(payload.data.is_typing);
                    handleTypingUpdated(userId, isTyping);

                    clearPeerTypingTimeout();
                    if (isTyping) {
                        peerTypingTimeoutRef.current = setTimeout(() => {
                            handleTypingUpdated(userId, false);
                        }, PEER_TYPING_TIMEOUT_MS);
                    }
                }
            } catch {
                // Ignore malformed transport events.
            }
        };

        return () => {
            clearPeerTypingTimeout();
            socketRef.current = null;
            socket.onmessage = null;
            socket.close();
        };
    }, [chatId, clearPeerTypingTimeout]);

    return { sendTypingSet, sendMessageRead };
}
