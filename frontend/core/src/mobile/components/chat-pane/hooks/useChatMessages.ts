import { useState, useRef, useCallback } from 'react';
import type { Message, MessageReaction } from '@/entities/message';
import { markMessageRead } from '@/entities/message';
import { applyPeerReadAt, maxReadAt } from '@/entities/chat-pane/lib/readReceipts';
import { notifyChatsChanged } from '@/entities/chat';
import { useMessageHistory } from '@/entities/chat-pane/lib/useMessageHistory';

interface UseChatMessagesProps {
    chatId: string;
    sendMessageRead: (messageId: string) => boolean;
    clearReply: (messageId: string) => void;
    setActionError: (error: string | null) => void;
}

export const useChatMessages = ({ chatId, sendMessageRead, clearReply, setActionError }: UseChatMessagesProps) => {
    const [lastReadAt, setLastReadAt] = useState<string | null>(null);
    const lastReadAtRef = useRef<string | null>(null);
    const peerLastReadAtRef = useRef<string | null>(null);
    const pendingMarkIdRef = useRef<string | null>(null);

    const clearPendingMark = useCallback((messageId?: string) => {
        if (messageId && pendingMarkIdRef.current === messageId) {
            pendingMarkIdRef.current = null;
        }
    }, []);

    const clearDeletedMessageTargets = useCallback((messageId: string) => {
        clearPendingMark(messageId);
        clearReply(messageId);
    }, [clearPendingMark, clearReply]);

    const { messages, setMessages, refreshMessages, handleMessageDeleted, editMessage, deleteMessage } = useMessageHistory({
        chatId,
        peerLastReadAtRef,
        onMessageDeleted: clearDeletedMessageTargets,
        setActionError,
    });

    const updateLastReadAt = useCallback((readAt: string) => {
        const next = maxReadAt(lastReadAtRef.current, readAt);
        lastReadAtRef.current = next;
        setLastReadAt(next);
    }, []);

    const updatePeerLastReadAt = useCallback((readAt: string) => {
        const next = maxReadAt(peerLastReadAtRef.current, readAt);
        peerLastReadAtRef.current = next;
        setMessages((prev) => applyPeerReadAt(prev, next));
    }, [setMessages]);

    const handleIncomingFullyVisible = useCallback(
        (message: Message, chatLastReadAt: string | null | undefined) => {
            const currentLastReadAt = maxReadAt(lastReadAtRef.current, chatLastReadAt ?? null);
            if (
                currentLastReadAt &&
                new Date(message.createdAt).getTime() <= new Date(currentLastReadAt).getTime()
            ) {
                return;
            }
            if (pendingMarkIdRef.current === message.id) {
                return;
            }

            pendingMarkIdRef.current = message.id;

            const sent = sendMessageRead(message.id);
            if (!sent) {
                void markMessageRead(chatId, message.id)
                    .then(() => {
                        if (pendingMarkIdRef.current === message.id) {
                            pendingMarkIdRef.current = null;
                            updateLastReadAt(message.createdAt);
                        }
                        notifyChatsChanged();
                    })
                    .catch(() => {
                        if (pendingMarkIdRef.current === message.id) {
                            pendingMarkIdRef.current = null;
                        }
                    });
            }
        },
        [chatId, sendMessageRead, updateLastReadAt],
    );

    const handleReactionChange = useCallback((messageId: string, reaction: MessageReaction) => {
        setMessages((prev) =>
            prev.map((message) => {
                if (message.id !== messageId) {
                    return message;
                }
                const others = message.reactions.filter((item) => item.userId !== reaction.userId);
                if (!reaction.reaction) {
                    return {
                        ...message,
                        reactions: others,
                    };
                }
                return {
                    ...message,
                    reactions: [...others, reaction],
                };
            }),
        );
    }, [setMessages]);

    const resetMessages = useCallback(() => {
        setLastReadAt(null);
        lastReadAtRef.current = null;
        peerLastReadAtRef.current = null;
        pendingMarkIdRef.current = null;
    }, []);

    return {
        messages,
        lastReadAt,
        refreshMessages,
        handleMessageDeleted,
        editMessage,
        deleteMessage,
        updateLastReadAt,
        updatePeerLastReadAt,
        handleIncomingFullyVisible,
        handleReactionChange,
        clearPendingMark,
        resetMessages,
    };
}
