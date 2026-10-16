import { useEffect, useRef } from 'react';
import type { ChatWsPayload, PeerPresence } from '@/entities/chat-pane/model/types';
import {
    presenceMapFromUsers,
    toPeerPresence,
} from '@/entities/chat-pane/model/toPeerPresence';
import { getAccessToken } from '@/shared/auth/accessToken';
import { getChatApiBaseUrl } from '@/shared/config';

const PEER_TYPING_TIMEOUT_MS = 5000;

interface UseChatSocketProps {
    chatId: string;
    onMessageCreated: () => void;
    onMessageRead: (readerId: string, readAt: string, messageId?: string) => void;
    onReactionUpdated: (messageId: string, userId: string, reaction: string | null, createdAt: string) => void;
    onReplyUpdated: () => void;
    onPresenceUpdated: (userId: string, presence: PeerPresence) => void;
    onTypingUpdated: (userId: string, isTyping: boolean) => void;
}

export function useChatSocket({
    chatId,
    onMessageCreated,
    onMessageRead,
    onReactionUpdated,
    onReplyUpdated,
    onPresenceUpdated,
    onTypingUpdated,
}: UseChatSocketProps) {
    const socketRef = useRef<WebSocket | null>(null);
    const peerTypingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const clearPeerTypingTimeout = () => {
        if (peerTypingTimeoutRef.current) {
            clearTimeout(peerTypingTimeoutRef.current);
            peerTypingTimeoutRef.current = null;
        }
    };

    const sendTypingSet = (isTyping: boolean) => {
        if (socketRef.current?.readyState === WebSocket.OPEN) {
            socketRef.current.send(
                JSON.stringify({
                    type: 'typing.set',
                    data: { room_id: chatId, is_typing: isTyping },
                }),
            );
        }
    };

    const sendMessageRead = (messageId: string) => {
        if (socketRef.current?.readyState === WebSocket.OPEN) {
            socketRef.current.send(
                JSON.stringify({
                    type: 'message.read',
                    data: { room_id: chatId, message_id: messageId },
                }),
            );
            return true;
        }
        return false;
    };

    useEffect(() => {
        const token = getAccessToken();
        if (!token) return;

        const url = new URL('/ws', getChatApiBaseUrl());
        url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
        const socket = new WebSocket(url, ['bearer', token]);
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
                    onReactionUpdated(messageId, userId, reactionValue ?? null, createdAt);
                    return;
                }

                if (payload.data?.room_id === chatId && payload.type === 'message.created') {
                    clearPeerTypingTimeout();
                    const senderId = payload.data.sender_id;
                    if (senderId) {
                        onTypingUpdated(senderId, false);
                    }
                    onMessageCreated();
                    return;
                }

                if (payload.type === 'reply.updated' && payload.data?.room_id === chatId) {
                    onReplyUpdated();
                    return;
                }

                if (
                    payload.type === 'message.read' &&
                    payload.data?.room_id === chatId &&
                    payload.data.user_id &&
                    payload.data.read_at
                ) {
                    const { user_id: readerId, read_at: readAt, message_id: messageId } = payload.data;
                    onMessageRead(readerId, readAt, messageId);
                    return;
                }

                if (payload.type === 'presence.snapshot' && Array.isArray(payload.data?.users)) {
                    const presenceMap = presenceMapFromUsers(payload.data.users);
                    Object.entries(presenceMap).forEach(([userId, presence]) => {
                        onPresenceUpdated(userId, presence);
                    });
                    return;
                }

                if (payload.type === 'presence.updated' && payload.data?.user_id) {
                    const presence = toPeerPresence(payload.data);
                    if (!presence) return;
                    const userId = payload.data.user_id;
                    onPresenceUpdated(userId, presence);
                    return;
                }

                if (
                    payload.type === 'typing.updated' &&
                    payload.data?.room_id === chatId &&
                    payload.data.user_id
                ) {
                    const userId = payload.data.user_id;
                    const isTyping = Boolean(payload.data.is_typing);
                    onTypingUpdated(userId, isTyping);

                    clearPeerTypingTimeout();
                    if (isTyping) {
                        peerTypingTimeoutRef.current = setTimeout(() => {
                            onTypingUpdated(userId, false);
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
            socket.close();
        };
    }, [chatId, onMessageCreated, onMessageRead, onReactionUpdated, onReplyUpdated, onPresenceUpdated, onTypingUpdated]);

    return { sendTypingSet, sendMessageRead };
}