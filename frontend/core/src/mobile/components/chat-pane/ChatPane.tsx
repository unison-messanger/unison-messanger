import { EditMessageDialog } from '@/features/chat-tools/EditMessageDialog';
import { HistorySearchResults } from './HistorySearchResults';
import { RoomDetailsDialog } from '@/features/chat-tools/RoomDetailsDialog';
import { useAppDispatch, useAppSelector } from '@/app/store';
import { notifyChatsChanged } from '@/entities/chat';
import { selectChat, selectChatError, selectChatLoading, fetchChat } from '@/entities/chat/store/chatStore';
import { getUserIdFromAccessToken, selectUserProfile, type UserPreview } from '@/entities/user';
import { useTranslation } from '@/shared/i18n';
import { useCallback, useEffect, useMemo, useRef, useState, type FC } from 'react';
import { MobileChatPane, MobileChatSearchToolbar, type ProfileOrigin } from '@unison-messanger/ui-kit';
import { PeerProfile } from './PeerProfile';
import { ChatHeader } from './components/ChatHeader/ChatHeader';
import { MessageComposer } from './MessageComposer';
import { MessageList } from './MessageList';
import { useChatSocket } from './hooks/useChatSocket';
import { useChatMessages } from './hooks/useChatMessages';
import { useComposer } from './hooks/useComposer';
import { usePresence } from './hooks/usePresence';
import { maxReadAt } from '@/entities/chat-pane/lib/readReceipts';
import { getAccessToken } from '@/shared/auth';
import { getMessageContext } from '@/entities/message/api/listMessages';
import type { Message } from '@/entities/message';
import { useMobileChatSearch } from '@/features/chat-tools/useMobileChatSearch';
import { chatSearchLabels } from '@/features/chat-tools/chatSearchLabels';
import { watchHistoryChanges } from '@/features/chat-tools/historySearch';
import { getExpiredMessageIds, nextMessageExpiry, removeMessages, scheduleExpiry } from '@/entities/chat-pane/lib/messageExpiry';

interface ChatPaneProps {
    chatId: string;
}

export const ChatPane: FC<ChatPaneProps> = ({ chatId }) => {
    const { t, locale } = useTranslation();
    const labels = chatSearchLabels(t, locale);
    const dispatch = useAppDispatch();
    const chat = useAppSelector(selectChat);
    const loading = useAppSelector(selectChatLoading);
    const error = useAppSelector(selectChatError);
    const ownProfile = useAppSelector(selectUserProfile);
    const [dialog, setDialog] = useState<'search' | 'details' | 'profile' | null>(null);
    const [profileOrigin, setProfileOrigin] = useState<ProfileOrigin>();
    const [searchQuery, setSearchQuery] = useState('');
    const [editingId, setEditingId] = useState<string | null>(null);
    const [historyWindow, setHistoryWindow] = useState<Message[] | null>(null);
    const [focusedMessageId, setFocusedMessageId] = useState<string | null>(null);
    const jumpAbort = useRef<AbortController | null>(null);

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
        setSearchQuery('');
        setHistoryWindow(null);
        setFocusedMessageId(null);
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

    const search = useMobileChatSearch(chatId, dialog === 'search', searchQuery, locale, messages);

    const jumpToMessage = useCallback(async (id: string) => {
        if ((historyWindow ?? messages).some(message => message.id === id)) { setFocusedMessageId(id); return; }
        if (messages.some(message => message.id === id)) { setHistoryWindow(null); setFocusedMessageId(id); return; }
        jumpAbort.current?.abort();
        const controller = new AbortController();
        jumpAbort.current = controller;
        const context = await getMessageContext(chatId, { messageId: id }, controller.signal);
        if (controller.signal.aborted) return;
        setHistoryWindow(context.messages);
        setFocusedMessageId(context.anchorId);
    }, [chatId, historyWindow, messages]);

    useEffect(() => {
        if (dialog !== 'search' || search.listMode || !search.selected?.id) return;
        void jumpToMessage(search.selected.id).catch(error => {
            if (error?.name !== 'AbortError') setActionError(t('messenger.historyLoadFailed'));
        });
    }, [dialog, search.listMode, search.selected?.id, jumpToMessage, setActionError, t]);

    useEffect(() => {
        const unsubscribe = watchHistoryChanges(chatId, change => setHistoryWindow(items => items ? change(items) : null));
        return () => { unsubscribe?.(); jumpAbort.current?.abort(); };
    }, [chatId]);

    useEffect(() => {
        const expiry = nextMessageExpiry(historyWindow ?? []);
        if (expiry === null) return;
        return scheduleExpiry(expiry, () => setHistoryWindow(items => items ? removeMessages(items, getExpiredMessageIds(items)) : null));
    }, [historyWindow]);

    const closeSearch = () => { jumpAbort.current?.abort(); setDialog(null); setSearchQuery(''); };
    const jumpToDate = async (date: string) => {
        jumpAbort.current?.abort();
        const controller = new AbortController();
        jumpAbort.current = controller;
        const context = await getMessageContext(chatId, { at: new Date(`${date}T00:00:00`).toISOString() }, controller.signal);
        if (controller.signal.aborted) return;
        setHistoryWindow(context.messages);
        setFocusedMessageId(context.anchorId);
        setDialog(null);
        setSearchQuery('');
    };

    const formattedCount = search.total === undefined ? '…'
        : `${new Intl.NumberFormat(locale).format(search.total)}${search.partial ? '+' : ''}`;
    const counterLabel = !searchQuery ? undefined : search.listMode
        ? labels('count').replace('{count}', formattedCount)
        : labels('position').replace('{position}', String(search.total ? search.index + 1 : 0)).replace('{count}', formattedCount);

    if (loading) return <MobileChatPane emptyMessage="Loading…" />;
    if (!chat || error) return <MobileChatPane emptyMessage={error ?? t('messenger.chatNotFound')} />;

    const peerPresence = chat.peerUserId ? (presenceByUserId[chat.peerUserId] ?? null) : null;
    const effectiveLastReadAt = maxReadAt(lastReadAt, chat.lastReadAt);
    const editingMessage = messages.find(({ id }) => id === editingId);
    const token = getAccessToken();
    const viewerId = token ? getUserIdFromAccessToken(token) : null;

    return (
        <MobileChatPane onContextMenu={event => event.preventDefault()} searching={dialog === 'search'}
            header={<ChatHeader title={chat.title} avatarUrl={chat.avatarUrl} presence={peerPresence}
                onSearchHistory={() => { setSearchQuery(''); setDialog('search'); }}
                isSearching={dialog === 'search'} searchValue={searchQuery} onSearchChange={setSearchQuery}
                onCloseSearch={closeSearch}
                onOpenProfile={chat.type !== 'group' && chat.peerUserId ? origin => { setProfileOrigin(origin); setDialog('profile'); } : undefined}
                onOpenDetails={() => setDialog('details')} />}
            alert={actionError || (dialog === 'search' && search.statsError ? labels('failed') : null)}
            toolbar={<MobileChatSearchToolbar searching={dialog === 'search'} counterLabel={counterLabel}
                busy={search.partial} busyLabel={labels('searching')} listMode={search.listMode}
                toggleLabel={labels(search.listMode ? 'showChat' : 'showList')}
                onToggleList={searchQuery ? () => search.setListMode(!search.listMode) : undefined}
                previousLabel={labels('previous')} nextLabel={labels('next')} latestLabel={labels('latest')}
                canPrevious={search.canPrevious} canNext={search.canNext} onPrevious={search.previous} onNext={search.next}
                onReturnLatest={historyWindow || (focusedMessageId && focusedMessageId !== messages[messages.length - 1]?.id)
                    ? () => { setHistoryWindow(null); setFocusedMessageId(messages[messages.length - 1]?.id ?? null); } : undefined}
                calendar={{ locale, title: labels('searchByDate'), closeLabel: t('common.close'), doneLabel: labels('done'),
                    monthLabel: labels('month'), yearLabel: labels('year'), previousMonthLabel: labels('previousMonth'), nextMonthLabel: labels('nextMonth'),
                    errorLabel: labels('failed'), minDate: search.stats?.first_message_at, maxDate: search.stats?.last_message_at,
                    initialDate: (historyWindow ?? messages).find(message => message.id === focusedMessageId)?.createdAt || search.stats?.last_message_at,
                    onSelect: jumpToDate }} />}
            composer={<MessageComposer
                ref={composerRef}
                onSend={(text, attachments) => handleSend(chatId, text, attachments, refreshMessages)}
                onTypingChange={sendTypingSet}
                replyTo={replyTo ?? undefined}
                onReplyClear={() => clearReply()}
                userPreviewSeed={userPreviewSeed}
            />}
        >
            <MessageList
                chat={chat}
                messages={historyWindow ?? messages}
                lastReadAt={effectiveLastReadAt}
                canInitialScroll={!historyWindow}
                focusedMessageId={focusedMessageId}
                searchQuery={dialog === 'search' ? searchQuery : undefined}
                userPreviewSeed={userPreviewSeed}
                onIncomingFullyVisible={(message) => { if (dialog !== 'search') handleIncomingFullyVisible(message, chat?.lastReadAt); }}
                onReactionChange={handleReactionChange}
                onReply={handleReply}
                onEdit={({ id }) => setEditingId(id)}
                showAuthor={chat.type === 'group'}
                onDelete={deleteMessage}
            />
            {dialog === 'search' && search.listMode ? <HistorySearchResults key={chatId}
                messages={search.matches} loading={search.loading} error={search.error} loadMore={search.loadMore}
                userPreviewSeed={userPreviewSeed} onSelect={id => {
                    search.select(id);
                    void jumpToMessage(id).then(() => search.setListMode(false), () => setActionError(labels('failed')));
                }} /> : null}
            {dialog === 'profile' && viewerId ? <PeerProfile key={chatId} chat={chat} presence={peerPresence} viewerId={viewerId}
                origin={profileOrigin} onClose={() => setDialog(null)} onSearch={() => { setSearchQuery(''); setDialog('search'); }}
                onRefresh={() => dispatch(fetchChat(chatId)).unwrap()} onRefreshHistory={refreshMessages} /> : null}
            {dialog === 'details' && viewerId ? <RoomDetailsDialog key={chatId}
                chat={chat} viewerId={viewerId} onClose={() => setDialog(null)}
                onRefresh={() => dispatch(fetchChat(chatId)).unwrap()}
                onRefreshHistory={refreshMessages} /> : null}
            {editingMessage ? <EditMessageDialog key={editingMessage.id} message={editingMessage}
                onSave={editMessage} onClose={() => setEditingId(null)} /> : null}
        </MobileChatPane>
    );
};
