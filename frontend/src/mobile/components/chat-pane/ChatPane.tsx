import { useAppDispatch, useAppSelector } from '@/app/store';
import { notifyChatsChanged } from '@/entities/chat';
import { preparePhotoOrVideo } from '@/entities/chat-pane/lib/prepareChatMedia';
import {
    applyPeerReadAt,
    maxReadAt,
} from '@/entities/chat-pane/lib/readReceipts';
import { sendMessageRead } from '@/entities/chat-pane/lib/sendMessageRead';
import { sendTypingSet } from '@/entities/chat-pane/lib/sendTypingSet';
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
    listMessages,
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
import { getAccessToken } from '@/shared/auth/accessToken';
import { getChatApiBaseUrl } from '@/shared/config';
import { useTranslation } from '@/shared/i18n';
import {
    useCallback,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import styles from './ChatPane.module.css';
import { ChatHeader } from './components/ChatHeader/ChatHeader';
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

export function ChatPane({ chatId }: ChatPaneProps) {
    const { t } = useTranslation();
    const dispatch = useAppDispatch();
    const chat = useAppSelector(selectChat);
    const loading = useAppSelector(selectChatLoading);
    const error = useAppSelector(selectChatError);
    const ownProfile = useAppSelector(selectUserProfile);
    const [messages, setMessages] = useState<Message[]>([]);
    const [replyTo, setReplyTo] = useState<Message | null>(null);
    const [lastReadAt, setLastReadAt] = useState<string | null>(null);
    const [sendError, setSendError] = useState<string | null>(null);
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
    const paneRef = useRef<HTMLDivElement>(null);

    const clearPeerTypingTimeout = () => {
        if (peerTypingTimeoutRef.current) {
            clearTimeout(peerTypingTimeoutRef.current);
            peerTypingTimeoutRef.current = null;
        }
    };

    const refreshMessages = useCallback(async () => {
        const next = await listMessages(chatId);
        setMessages(applyPeerReadAt(next, peerLastReadAtRef.current));
    }, [chatId]);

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
    }, [chat?.id, chat?.peerLastReadAt]);

    useEffect(() => {
        void dispatch(fetchChat(chatId));
        setSendError(null);
        setMessages([]);
        setReplyTo(null);
        setLastReadAt(null);
        lastReadAtRef.current = null;
        peerLastReadAtRef.current = null;
        pendingMarkIdRef.current = null;
        setPresenceByUserId({});
        clearPeerTypingTimeout();

        void refreshMessages().catch(() => {
            setMessages([]);
        });

        const token = getAccessToken();
        if (!token) return;

        const ownUserId = getUserIdFromAccessToken(token);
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
                    payload.type === 'reply.updated' &&
                    payload.data?.room_id === chatId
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
                        return;
                    }

                    const peerUserId = peerUserIdRef.current;
                    if (!peerUserId || readerId === peerUserId) {
                        peerLastReadAtRef.current = readAt;
                        setMessages((prev) => applyPeerReadAt(prev, readAt));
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
    }, [chatId, dispatch, refreshMessages]);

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
            lastReadAtRef.current = message.createdAt;
            setLastReadAt(message.createdAt);

            const sent = sendMessageRead(socketRef.current, chatId, message.id);
            if (!sent) {
                void markMessageRead(chatId, message.id)
                    .then(() => {
                        pendingMarkIdRef.current = null;
                        notifyChatsChanged();
                    })
                    .catch(() => {
                        pendingMarkIdRef.current = null;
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
        [],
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

    useLayoutEffect(() => {
        const pane = paneRef.current;
        const composer = pane?.querySelector(`.${styles.composer}`);
        if (!pane || !(composer instanceof HTMLElement)) {
            return;
        }

        const syncHeight = () => {
            pane.style.setProperty(
                '--composer-height',
                `${composer.offsetHeight}px`,
            );
        };

        syncHeight();
        const observer = new ResizeObserver(syncHeight);
        observer.observe(composer);
        return () => observer.disconnect();
    }, [chat?.id, loading, error]);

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
                <p className={styles.emptyTitle}>
                    {error ?? t('messenger.chatNotFound')}
                </p>
            </div>
        );
    }

    const peerPresence = chat.peerUserId
        ? (presenceByUserId[chat.peerUserId] ?? null)
        : null;
    const effectiveLastReadAt = maxReadAt(lastReadAt, chat.lastReadAt);

    const handleSend = async (
        text: string,
        attachments: ComposerAttachment[],
    ) => {
        setSendError(null);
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
                        groups[prepared.kind].push({
                            kind: prepared.kind,
                            mediaKey: uploaded.mediaKey,
                            mimeType: uploaded.mimeType,
                            sizeBytes: uploaded.sizeBytes,
                            fileName: uploaded.fileName,
                            width: uploaded.width,
                            height: uploaded.height,
                            durationMs: uploaded.durationMs,
                        });
                    } else {
                        const uploaded = await uploadChatMedia(
                            chatId,
                            item.file,
                            'file',
                        );
                        groups.file.push({
                            kind: 'file',
                            mediaKey: uploaded.mediaKey,
                            mimeType: uploaded.mimeType,
                            sizeBytes: uploaded.sizeBytes,
                            fileName: uploaded.fileName,
                        });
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
                        kind,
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
                await addReply(chatId, parentMessageId, createdMessageId);
            }

            setReplyTo(null);
            await refreshMessages();
            notifyChatsChanged();
        } catch (sendErr) {
            setSendError(
                sendErr instanceof Error ? sendErr.message : 'Send failed',
            );
            throw sendErr;
        }
    };

    return (
        <div className={styles.pane} ref={paneRef}>
            <ChatHeader
                title={chat.title}
                avatarUrl={chat.avatarUrl}
                presence={peerPresence}
            />
            {sendError && <p role="alert">{sendError}</p>}
            <MessageList
                chatId={chatId}
                messages={messages}
                lastReadAt={effectiveLastReadAt}
                canInitialScroll
                userPreviewSeed={userPreviewSeed}
                onIncomingFullyVisible={handleIncomingFullyVisible}
                onReactionChange={handleReactionChange}
                onReply={handleReply}
            />
            <MessageComposer
                ref={composerRef}
                onSend={handleSend}
                onTypingChange={handleTypingChange}
                replyTo={replyTo ?? undefined}
                userPreviewSeed={userPreviewSeed}
            />
        </div>
    );
}
