import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { notifyChatsChanged } from '@/entities/chat';
import { deleteMessage as requestDeleteMessage, listMessages, type DeleteMessageScope, type Message } from '@/entities/message';
import { useTranslation } from '@/shared/i18n';
import { applyPeerReadAt } from './readReceipts';

interface UseMessageHistoryOptions {
    chatId: string;
    peerLastReadAtRef: RefObject<string | null>;
    onMessageDeleted: (messageId: string) => void;
    setActionError: (error: string | null) => void;
}

export function useMessageHistory({
    chatId,
    peerLastReadAtRef,
    onMessageDeleted,
    setActionError,
}: UseMessageHistoryOptions) {
    const { t } = useTranslation();
    const [messages, setMessages] = useState<Message[]>([]);
    const activeChatIdRef = useRef<string | null>(null);
    const requestVersionRef = useRef(0);

    useEffect(() => {
        activeChatIdRef.current = chatId;
        setMessages([]);
        return () => {
            activeChatIdRef.current = null;
            requestVersionRef.current += 1;
        };
    }, [chatId]);

    const refreshMessages = useCallback(async () => {
        if (activeChatIdRef.current !== chatId) return;
        const version = ++requestVersionRef.current;
        const next = await listMessages(chatId);
        if (version === requestVersionRef.current) {
            setMessages(applyPeerReadAt(next, peerLastReadAtRef.current));
        }
    }, [chatId, peerLastReadAtRef]);

    const handleMessageDeleted = useCallback((messageId: string) => {
        if (activeChatIdRef.current !== chatId) return;
        setMessages((current) => current
            .filter((message) => message.id !== messageId)
            .map((message) => message.replyTo?.messageId === messageId
                ? { ...message, replyTo: null }
                : message));
        onMessageDeleted(messageId);
        void refreshMessages().catch(() => {
            // Keep the updated local history if refreshing it fails.
        });
    }, [chatId, onMessageDeleted, refreshMessages]);

    const deleteMessage = useCallback(async (messageId: string, scope: DeleteMessageScope) => {
        if (activeChatIdRef.current !== chatId) return;
        setActionError(null);
        try {
            await requestDeleteMessage(chatId, messageId, scope);
        } catch {
            if (activeChatIdRef.current === chatId) {
                setActionError(t('messenger.deleteMessageFailed'));
            }
            return;
        }
        handleMessageDeleted(messageId);
        notifyChatsChanged();
    }, [chatId, handleMessageDeleted, setActionError, t]);

    return { messages, setMessages, refreshMessages, handleMessageDeleted, deleteMessage };
}
