import { EditMessageDialog } from '@/features/chat-tools/EditMessageDialog';
import { HistorySearchDialog } from '@/features/chat-tools/HistorySearchDialog';
import { RoomDetailsDialog } from '@/features/chat-tools/RoomDetailsDialog';
import { useAppDispatch, useAppSelector } from '@/app/store';
import { notifyChatsChanged } from '@/entities/chat';
import { preparePhotoOrVideo } from '@/entities/chat-pane/lib/prepareChatMedia';
import {
    applyPeerReadAt,
    maxReadAt,
} from '@/entities/chat-pane/lib/readReceipts';
import { sendMessageRead } from '@/entities/chat-pane/lib/sendMessageRead';
import { sendTypingSet } from '@/entities/chat-pane/lib/sendTypingSet';
import { useMessageHistory } from '@/entities/chat-pane/lib/useMessageHistory';
import {
    mergePresenceKeepTyping,
    presenceMapFromUsers,
    toPeerPresence,
    withTypingState,
} from '@/entities/chat-pane/model/toPeerPresence';
import type {
    ChatWsPayload,
    PeerPresence,
} from '@/entities/chat-pane/model/types';
import {
    fetchChat,
    selectChat,
    selectChatError,
    selectChatLoading,
} from '@/entities/chat/store/chatStore';
import {
    addReply,
    markMessageRead,
    sendMediaMessage,
    sendMessage,
    uploadChatMedia,
    type Message,
    type MessageReaction,
    type SendAttachmentInput,
} from '@/entities/message';
import { selectUserProfile, type UserPreview } from '@/entities/user';
import { getUserIdFromAccessToken } from '@/entities/user/model/getUserIdFromAccessToken';
import { getAccessToken } from 'auth/client';
import { isApiError } from '@/shared/api';
import { getChatWebSocketUrl } from '@/shared/config';
import { useTranslation } from '@/shared/i18n';
import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState, type FC,
} from 'react';
import { ChatHeader } from './ChatHeader';
import { DesktopChatPane } from '@unison-messanger/ui-kit';
import { PeerProfile } from './PeerProfile';
import type {
    ComposerAttachment,
    MessageComposerHandle,
} from './MessageComposer';
import { MessageComposer } from './MessageComposer';
import { MessageList } from './MessageList';

const PEER_TYPING_TIMEOUT_MS = 5000;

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
    const [dialog, setDialog] = useState<'search' | 'details' | 'profile' | null>(null);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [replyTo, setReplyTo] = useState<Message | null>(null);
    const [lastReadAt, setLastReadAt] = useState<string | null>(null);
    const [actionError, setActionError] = useState<string | null>(null);
    const [presenceByUserId, setPresenceByUserId] = useState<
        Record<string, PeerPresence>
    >({});
    const socketRef = useRef<WebSocket | null>(null);
    const peerTypingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
        null,
    );
    const peerUserIdRef = useRef<string | null>(null);
    const peerLastReadAtRef = useRef<string | null>(null);
    const pendingMarkIdRef = useRef<string | null>(null);
    const lastReadAtRef = useRef<string | null>(null);
    const composerRef = useRef<MessageComposerHandle>(null);

    const clearDeletedMessageTargets = useCallback((messageId: string) => {
        setReplyTo((current) => current?.id === messageId ? null : current);
        if (pendingMarkIdRef.current === messageId) {
            pendingMarkIdRef.current = null;
        }
    }, []);

    const { messages, setMessages, refreshMessages, handleMessageDeleted, editMessage, deleteMessage } = useMessageHistory({
        chatId,
        peerLastReadAtRef,
        onMessageDeleted: clearDeletedMessageTargets,
        setActionError,
    });

    const clearPeerTypingTimeout = () => {
        if (peerTypingTimeoutRef.current) {
            clearTimeout(peerTypingTimeoutRef.current);
            peerTypingTimeoutRef.current = null;
        }
    };

    useEffect(() => {
        lastReadAtRef.current = lastReadAt;
    }, [lastReadAt]);

    useEffect(() => {
        peerUserIdRef.current = chat?.peerUserId || null;
    }, [chat?.peerUserId]);

    useEffect(() => {
        if (!chat?.peerLastReadAt) {
            return;
        }
        const next = maxReadAt(peerLastReadAtRef.current, chat.peerLastReadAt);
        peerLastReadAtRef.current = next;
        setMessages((prev) => applyPeerReadAt(prev, next));
    }, [chat?.id, chat?.peerLastReadAt, setMessages]);

    useEffect(() => {
        void dispatch(fetchChat(chatId));
        setDialog(null);
        setEditingId(null);
        setActionError(null);
        setReplyTo(null);
        setLastReadAt(null);
        lastReadAtRef.current = null;
        peerLastReadAtRef.current = null;
        pendingMarkIdRef.current = null;
        setPresenceByUserId({});
        clearPeerTypingTimeout();

        void refreshMessages().catch(() => {});

        const token = getAccessToken();
        if (!token) return;

        const ownUserId = getUserIdFromAccessToken(token);
        const socket = new WebSocket(getChatWebSocketUrl(), ['bearer', token]);
        socketRef.current = socket;

        socket.onmessage = (event) => {
            try {
                const payload = JSON.parse(String(event.data)) as ChatWsPayload;

                if (
                    payload.type === 'reaction.updated' &&
                    payload.data?.room_id === chatId &&
                    payload.data.message_id &&
                    payload.data.user_id &&
                    typeof payload.data.reaction === 'string'
                ) {
                    const messageId = payload.data.message_id;
                    const userId = payload.data.user_id;
                    const reactionValue = payload.data.reaction;
                    const createdAt =
                        payload.data.created_at ?? new Date().toISOString();

                    setMessages((prev) =>
                        prev.map((message) => {
                            if (message.id !== messageId) {
                                return message;
                            }
                            const others = message.reactions.filter(
                                (item) => item.userId !== userId,
                            );
                            if (!reactionValue) {
                                return {
                                    ...message,
                                    reactions: others,
                                };
                            }
                            return {
                                ...message,
                                reactions: [
                                    ...others,
                                    {
                                        messageId,
                                        userId,
                                        reaction: reactionValue,
                                        createdAt,
                                    },
                                ],
                            };
                        }),
                    );
                    return;
                }

                if (
                    payload.data?.room_id === chatId &&
                    payload.type === 'message.created'
                ) {
                    const senderId = payload.data.sender_id;
                    if (senderId) {
                        clearPeerTypingTimeout();
                        setPresenceByUserId((prev) => {
                            const current = prev[senderId];
                            if (!current?.isTyping) {
                                return prev;
                            }
                            return {
                                ...prev,
                                [senderId]: { ...current, isTyping: false },
                            };
                        });
                    }
                    void refreshMessages().catch(() => {
                        // Keep previous messages on refresh failure.
                    });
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

                if (payload.data?.room_id === chatId &&
                    (payload.type === 'room.updated' || payload.type === 'room.removed')) {
                    void dispatch(fetchChat(chatId));
                    if (payload.type === 'room.removed') setDialog(null);
                    return;
                }

                if (
                    payload.type === 'ready' ||
                    ((payload.type === 'reply.updated' || payload.type === 'message.updated') && payload.data?.room_id === chatId)
                ) {
                    void refreshMessages().catch(() => {
                        // Keep previous messages on refresh failure.
                    });
                    return;
                }

                if (
                    payload.type === 'message.read' &&
                    payload.data?.room_id === chatId &&
                    payload.data.user_id &&
                    payload.data.read_at
                ) {
                    const { user_id: readerId, read_at: readAt } = payload.data;

                    if (readerId === ownUserId) {
                        setLastReadAt((prev) => {
                            const next = maxReadAt(prev, readAt);
                            lastReadAtRef.current = next;
                            return next;
                        });
                        if (
                            pendingMarkIdRef.current === payload.data.message_id
                        ) {
                            pendingMarkIdRef.current = null;
                        }
                        notifyChatsChanged();
                        return;
                    }

                    const peerUserId = peerUserIdRef.current;
                    if (!peerUserId || readerId === peerUserId) {
                        const next = maxReadAt(peerLastReadAtRef.current, readAt);
                        peerLastReadAtRef.current = next;
                        setMessages((prev) => applyPeerReadAt(prev, next));
                    }
                    return;
                }

                if (
                    payload.type === 'presence.snapshot' &&
                    Array.isArray(payload.data?.users)
                ) {
                    setPresenceByUserId(
                        presenceMapFromUsers(payload.data.users),
                    );
                    return;
                }

                if (
                    payload.type === 'presence.updated' &&
                    payload.data?.user_id
                ) {
                    const presence = toPeerPresence(payload.data);
                    if (!presence) return;
                    const userId = payload.data.user_id;
                    setPresenceByUserId((prev) => ({
                        ...prev,
                        [userId]: mergePresenceKeepTyping(
                            prev[userId],
                            presence,
                        ),
                    }));
                    return;
                }

                if (
                    payload.type === 'typing.updated' &&
                    payload.data?.room_id === chatId &&
                    payload.data.user_id
                ) {
                    const userId = payload.data.user_id;
                    const isTyping = Boolean(payload.data.is_typing);

                    setPresenceByUserId((prev) => ({
                        ...prev,
                        [userId]: withTypingState(prev[userId], isTyping),
                    }));

                    clearPeerTypingTimeout();
                    if (isTyping) {
                        peerTypingTimeoutRef.current = setTimeout(() => {
                            setPresenceByUserId((prev) => {
                                const current = prev[userId];
                                if (!current?.isTyping) {
                                    return prev;
                                }
                                return {
                                    ...prev,
                                    [userId]: { ...current, isTyping: false },
                                };
                            });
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
    }, [chatId, dispatch, handleMessageDeleted, refreshMessages, setMessages]);

    const handleIncomingFullyVisible = useCallback(
        (message: Message) => {
            const currentLastReadAt = maxReadAt(
                lastReadAtRef.current,
                chat?.lastReadAt ?? null,
            );
            if (
                currentLastReadAt &&
                new Date(message.createdAt).getTime() <=
                    new Date(currentLastReadAt).getTime()
            ) {
                return;
            }
            if (pendingMarkIdRef.current === message.id) {
                return;
            }

            pendingMarkIdRef.current = message.id;

            const sent = sendMessageRead(socketRef.current, chatId, message.id);
            if (!sent) {
                void markMessageRead(chatId, message.id)
                    .then(() => {
                        if (pendingMarkIdRef.current === message.id) {
                            pendingMarkIdRef.current = null;
                            const next = maxReadAt(lastReadAtRef.current, message.createdAt);
                            lastReadAtRef.current = next;
                            setLastReadAt(next);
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
        [chat?.lastReadAt, chatId],
    );

    const handleReactionChange = useCallback(
        (messageId: string, reaction: MessageReaction) => {
            setMessages((prev) =>
                prev.map((message) => {
                    if (message.id !== messageId) {
                        return message;
                    }
                    const others = message.reactions.filter(
                        (item) => item.userId !== reaction.userId,
                    );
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
        },
        [setMessages],
    );

    const handleReply = useCallback((_message: Message) => {
        setReplyTo(_message);
        composerRef.current?.focus();
    }, []);

    const handleTypingChange = useCallback(
        (isTyping: boolean) => {
            sendTypingSet(socketRef.current, chatId, isTyping);
        },
        [chatId],
    );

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

    if (loading) return <DesktopChatPane emptyMessage="Loading…" />;
    if (!chat || error) return <DesktopChatPane emptyMessage={error ?? t('messenger.chatNotFound')} />;

    const peerPresence = chat.peerUserId
        ? (presenceByUserId[chat.peerUserId] ?? null)
        : null;
    const effectiveLastReadAt = maxReadAt(lastReadAt, chat.lastReadAt);
    const editingMessage = messages.find(({ id }) => id === editingId);
    const token = getAccessToken();
    const viewerId = token ? getUserIdFromAccessToken(token) : null;

    const handleSend = async (
        text: string,
        attachments: ComposerAttachment[],
    ) => {
        setActionError(null);
        const parentMessageId = replyTo?.id ?? null;
        try {
            let createdMessageId: string | null = null;

            if (attachments.length === 0) {
                const created = await sendMessage(chatId, text);
                createdMessageId = created.id;
            } else {
                const groups: Record<
                    'image' | 'video' | 'file',
                    SendAttachmentInput[]
                > = {
                    image: [],
                    video: [],
                    file: [],
                };

                for (const item of attachments) {
                    if (item.mode === 'photo_or_video') {
                        const prepared = await preparePhotoOrVideo(item.file);
                        const uploaded = await uploadChatMedia(
                            chatId,
                            prepared.file,
                            prepared.kind,
                            {
                                width: prepared.width,
                                height: prepared.height,
                                durationMs: prepared.durationMs,
                            },
                        );
                        groups[prepared.kind].push(uploaded);
                    } else {
                        const uploaded = await uploadChatMedia(
                            chatId,
                            item.file,
                            'file',
                        );
                        groups.file.push(uploaded);
                    }
                }

                let caption = text;
                for (const kind of ['image', 'video', 'file'] as const) {
                    const items = groups[kind];
                    if (items.length === 0) {
                        continue;
                    }
                    const created = await sendMediaMessage(
                        chatId,
                        items,
                        caption,
                    );
                    if (!createdMessageId) {
                        createdMessageId = created.id;
                    }
                    caption = '';
                }
            }

            if (parentMessageId && createdMessageId) {
                await addReply(chatId, parentMessageId, createdMessageId).catch((replyError: unknown) => {
                    // The message was sent even if a concurrent deletion removed its reply target.
                    if (!isApiError(replyError) || replyError.statusCode !== 404) throw replyError;
                });
            }

            setReplyTo(null);
            await refreshMessages();
            notifyChatsChanged();
        } catch (sendErr) {
            setActionError(
                sendErr instanceof Error ? sendErr.message : 'Send failed',
            );
            throw sendErr;
        }
    };

    return (
        <DesktopChatPane
            sidePanel={dialog === 'profile' && viewerId ? <PeerProfile key={chatId} chat={chat} presence={peerPresence} viewerId={viewerId}
                onClose={() => setDialog(null)} onSearch={() => setDialog('search')}
                onRefresh={() => dispatch(fetchChat(chatId)).unwrap()} onRefreshHistory={refreshMessages} /> : null}
            header={<ChatHeader
                title={chat.title}
                avatarUrl={chat.avatarUrl}
                presence={peerPresence}
                onSearchHistory={() => setDialog('search')}
                onOpenDetails={() => setDialog('details')}
                onOpenProfile={chat.type !== 'group' && chat.peerUserId ? () => setDialog(current => current === 'profile' ? null : 'profile') : undefined}
            />}
            alert={actionError}
            composer={<MessageComposer
                ref={composerRef}
                onSend={handleSend}
                onTypingChange={handleTypingChange}
                replyTo={replyTo ?? undefined}
                onReplyClear={() => setReplyTo(null)}
                userPreviewSeed={userPreviewSeed}
            />}
        >
            <MessageList
                chat={chat}
                messages={messages}
                lastReadAt={effectiveLastReadAt}
                canInitialScroll
                userPreviewSeed={userPreviewSeed}
                onIncomingFullyVisible={handleIncomingFullyVisible}
                onReactionChange={handleReactionChange}
                onReply={handleReply}
                onEdit={({ id }) => setEditingId(id)}
                showAuthor={chat.type === 'group'}
                onDelete={deleteMessage}
            />
            {dialog === 'search' ? <HistorySearchDialog key={chatId} chatId={chatId}
                onClose={() => setDialog(null)} /> : null}
            {dialog === 'details' && viewerId ? <RoomDetailsDialog key={chatId}
                chat={chat} viewerId={viewerId} onClose={() => setDialog(null)}
                onRefresh={() => dispatch(fetchChat(chatId)).unwrap()}
                onRefreshHistory={refreshMessages} /> : null}
            {editingMessage ? <EditMessageDialog key={editingMessage.id} message={editingMessage}
                onSave={editMessage} onClose={() => setEditingId(null)} /> : null}
        </DesktopChatPane>
    );
};
