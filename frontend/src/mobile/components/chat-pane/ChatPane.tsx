import { useAppDispatch, useAppSelector } from '@/app/store';
import { selectChat, selectChatError, selectChatLoading, fetchChat } from '@/entities/chat/store/chatStore';
import { getUserIdFromAccessToken, selectUserProfile, type UserPreview } from '@/entities/user';
import { useTranslation } from '@/shared/i18n';
import { useEffect, useMemo, type FC } from 'react';
import styles from './ChatPane.module.css';
import { ChatHeader } from './components/ChatHeader/ChatHeader';
import { MessageComposer } from './MessageComposer';
import { MessageList } from './MessageList';
import { useChatSocket } from './hooks/useChatSocket';
import { useChatMessages } from './hooks/useChatMessages';
import { useComposer } from './hooks/useComposer';
import { usePresence } from './hooks/usePresence';
import { useChatLayout } from './hooks/useChatLayout';
import { maxReadAt } from '@/entities/chat-pane/lib/readReceipts';
import { getAccessToken } from '@/shared/auth';

interface ChatPaneProps {
    chatId: string;
}

export const ChatPane: FC<ChatPaneProps> = ({ chatId }) => {
    const { t } = useTranslation();
    const dispatch = useAppDispatch();
    const chat = useAppSelector(selectChat);
    const loading = useAppSelector(selectChatLoading);
    const error = useAppSelector(selectChatError);
    const ownProfile = useAppSelector(selectUserProfile);

    const {
        presenceByUserId,
        peerUserIdRef,
        updatePresence,
        updateTypingState,
        setTypingFalse,
        resetPresence,
        updatePeerUserId,
    } = usePresence();

    const { sendTypingSet, sendMessageRead } = useChatSocket({
        chatId,
        onMessageCreated: () => {
            refreshMessages().catch(() => {});
        },
        onMessageRead: (readerId, readAt, messageId) => {
            const token = getAccessToken();
            const ownUserId = token ? getUserIdFromAccessToken(token) : null;
            if (readerId === ownUserId) {
                updateLastReadAt(readAt);
                clearPendingMark(messageId);
            } else {
                const peerUserId = peerUserIdRef.current;
                if (!peerUserId || readerId === peerUserId) {
                    updatePeerLastReadAt(readAt);
                }
            }
        },
        onReactionUpdated: () => {},
        onReplyUpdated: () => {
            refreshMessages().catch(() => {});
        },
        onPresenceUpdated: updatePresence,
        onTypingUpdated: (userId, isTyping) => {
            if (isTyping) {
                updateTypingState(userId, isTyping);
            } else {
                setTypingFalse(userId);
            }
        },
    });

    const {
        messages,
        lastReadAt,
        refreshMessages,
        updateLastReadAt,
        updatePeerLastReadAt,
        handleIncomingFullyVisible,
        handleReactionChange,
        clearPendingMark,
        resetMessages,
    } = useChatMessages({ chatId, sendMessageRead });

    const { replyTo, sendError, composerRef, handleReply, clearReply, clearSendError, handleSend } =
        useComposer();

    const { paneRef } = useChatLayout(chat?.id, loading, error);

    useEffect(() => {
        updatePeerUserId(chat?.peerUserId || null);
    }, [chat?.peerUserId, updatePeerUserId]);

    useEffect(() => {
        if (!chat?.peerLastReadAt) {
            return;
        }
        updatePeerLastReadAt(chat.peerLastReadAt);
    }, [chat?.id, chat?.peerLastReadAt, updatePeerLastReadAt]);

    useEffect(() => {
        void dispatch(fetchChat(chatId));
        clearSendError();
        resetMessages();
        clearReply();
        resetPresence();

        void refreshMessages().catch(() => {});
    }, [chatId, dispatch, refreshMessages, clearSendError, resetMessages, clearReply, resetPresence]);

    const userPreviewSeed = useMemo((): UserPreview[] => {
        const seed: UserPreview[] = [];
        if (ownProfile) {
            seed.push({
                id: ownProfile.id,
                name: ownProfile.displayName || ownProfile.username,
                avatarUrl: ownProfile.avatar || null,
            });
        }
        if (chat?.peerUserId) {
            seed.push({
                id: chat.peerUserId,
                name: chat.title,
                avatarUrl: chat.avatarUrl,
            });
        }
        return seed;
    }, [ownProfile, chat?.peerUserId, chat?.title, chat?.avatarUrl]);

    if (loading) {
        return (
            <div className={styles.empty}>
                <p className={styles.emptyTitle}>Loading…</p>
            </div>
        );
    }

    if (!chat || error) {
        return (
            <div className={styles.empty}>
                <p className={styles.emptyTitle}>{error ?? t('messenger.chatNotFound')}</p>
            </div>
        );
    }

    const peerPresence = chat.peerUserId ? (presenceByUserId[chat.peerUserId] ?? null) : null;
    const effectiveLastReadAt = maxReadAt(lastReadAt, chat.lastReadAt);

    return (
        <div onContextMenu={(e) => e.preventDefault()} className={styles.pane} ref={paneRef}>
            <ChatHeader title={chat.title} avatarUrl={chat.avatarUrl} presence={peerPresence} />
            {sendError && <p role="alert">{sendError}</p>}
            <MessageList
                chatId={chatId}
                messages={messages}
                lastReadAt={effectiveLastReadAt}
                canInitialScroll
                userPreviewSeed={userPreviewSeed}
                onIncomingFullyVisible={(message) => handleIncomingFullyVisible(message, chat?.lastReadAt)}
                onReactionChange={handleReactionChange}
                onReply={handleReply}
            />
            <MessageComposer
                ref={composerRef}
                onSend={(text, attachments) => handleSend(chatId, text, attachments, refreshMessages)}
                onTypingChange={sendTypingSet}
                replyTo={replyTo ?? undefined}
                userPreviewSeed={userPreviewSeed}
            />
        </div>
    );
}