import { EditMessageDialog } from '@/features/chat-tools/EditMessageDialog';
import { HistorySearchDialog } from '@/features/chat-tools/HistorySearchDialog';
import { RoomDetailsDialog } from '@/features/chat-tools/RoomDetailsDialog';
import { useAppDispatch, useAppSelector } from '@/app/store';
import { notifyChatsChanged } from '@/entities/chat';
import { getDeleteForEveryoneLabel } from '@/entities/chat-pane/lib/getDeleteForEveryoneLabel';
import { selectChat, selectChatError, selectChatLoading, fetchChat } from '@/entities/chat/store/chatStore';
import { getUserIdFromAccessToken, selectUserProfile, type UserPreview } from '@/entities/user';
import { useTranslation } from '@/shared/i18n';
import { useEffect, useMemo, useState, type FC } from 'react';
import { MobileChatPane } from '@unison-messanger/ui-kit';
import { ChatHeader } from './components/ChatHeader/ChatHeader';
import { MessageComposer } from './MessageComposer';
import { MessageList } from './MessageList';
import { useChatSocket } from './hooks/useChatSocket';
import { useChatMessages } from './hooks/useChatMessages';
import { useComposer } from './hooks/useComposer';
import { usePresence } from './hooks/usePresence';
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
    const [dialog, setDialog] = useState<'search' | 'details' | null>(null);
    const [editingId, setEditingId] = useState<string | null>(null);

    const {
        presenceByUserId,
        peerUserIdRef,
        updatePresence,
        updateTypingState,
        setTypingFalse,
        resetPresence,
        updatePeerUserId,
    } = usePresence();

    const { replyTo, actionError, setActionError, composerRef, handleReply, clearReply, handleSend } =
        useComposer();

    const { sendTypingSet, sendMessageRead } = useChatSocket({
        chatId,
        onRoomChanged: (removed) => {
            void dispatch(fetchChat(chatId));
            if (removed) setDialog(null);
        },
        onHistoryChanged: () => {
            void refreshMessages().catch(() => {});
        },
        onMessageDeleted: (messageId) => {
            handleMessageDeleted(messageId);
        },
        onMessageRead: (readerId, readAt, messageId) => {
            const token = getAccessToken();
            const ownUserId = token ? getUserIdFromAccessToken(token) : null;
            if (readerId === ownUserId) {
                updateLastReadAt(readAt);
                clearPendingMark(messageId);
                notifyChatsChanged();
            } else {
                const peerUserId = peerUserIdRef.current;
                if (!peerUserId || readerId === peerUserId) {
                    updatePeerLastReadAt(readAt);
                }
            }
        },
        onReactionUpdated: (messageId, userId, reaction, createdAt) => {
            handleReactionChange(messageId, { messageId, userId, reaction: reaction ?? '', createdAt });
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
        handleMessageDeleted,
        editMessage,
        deleteMessage,
        updateLastReadAt,
        updatePeerLastReadAt,
        handleIncomingFullyVisible,
        handleReactionChange,
        clearPendingMark,
        resetMessages,
    } = useChatMessages({ chatId, sendMessageRead, clearReply, setActionError });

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
        setDialog(null);
        setEditingId(null);
        setActionError(null);
        resetMessages();
        clearReply();
        resetPresence();

        void refreshMessages().catch(() => {});
    }, [chatId, dispatch, refreshMessages, setActionError, resetMessages, clearReply, resetPresence]);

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

    if (loading) return <MobileChatPane emptyMessage="Loading…" />;
    if (!chat || error) return <MobileChatPane emptyMessage={error ?? t('messenger.chatNotFound')} />;

    const peerPresence = chat.peerUserId ? (presenceByUserId[chat.peerUserId] ?? null) : null;
    const effectiveLastReadAt = maxReadAt(lastReadAt, chat.lastReadAt);
    const editingMessage = messages.find(({ id }) => id === editingId);
    const token = getAccessToken();
    const viewerId = token ? getUserIdFromAccessToken(token) : null;

    return (
        <MobileChatPane onContextMenu={event => event.preventDefault()}
            header={<ChatHeader title={chat.title} avatarUrl={chat.avatarUrl} presence={peerPresence}
                onSearchHistory={() => setDialog('search')} onOpenDetails={() => setDialog('details')} />}
            alert={actionError}
            composer={<MessageComposer
                ref={composerRef}
                onSend={(text, attachments) => handleSend(chatId, text, attachments, refreshMessages)}
                onTypingChange={sendTypingSet}
                replyTo={replyTo ?? undefined}
                userPreviewSeed={userPreviewSeed}
            />}
        >
            <MessageList
                chatId={chatId}
                messages={messages}
                lastReadAt={effectiveLastReadAt}
                canInitialScroll
                userPreviewSeed={userPreviewSeed}
                onIncomingFullyVisible={(message) => handleIncomingFullyVisible(message, chat?.lastReadAt)}
                onReactionChange={handleReactionChange}
                onReply={handleReply}
                onEdit={({ id }) => setEditingId(id)}
                showAuthor={chat.type === 'group'}
                onDelete={deleteMessage}
                deleteForEveryoneLabel={getDeleteForEveryoneLabel(chat, t)}
            />
            {dialog === 'search' ? <HistorySearchDialog key={chatId} chatId={chatId}
                onClose={() => setDialog(null)} /> : null}
            {dialog === 'details' && viewerId ? <RoomDetailsDialog key={chatId}
                chat={chat} viewerId={viewerId} onClose={() => setDialog(null)}
                onRefresh={() => dispatch(fetchChat(chatId)).unwrap()}
                onRefreshHistory={refreshMessages} /> : null}
            {editingMessage ? <EditMessageDialog key={editingMessage.id} message={editingMessage}
                onSave={editMessage} onClose={() => setEditingId(null)} /> : null}
        </MobileChatPane>
    );
};
