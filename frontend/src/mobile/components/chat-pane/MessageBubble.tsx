import { FC, useCallback, useEffect, useMemo, useRef } from 'react';
import { copyToClipboard } from '@/entities/chat-pane/lib/copyToClipboard';
import { formatBytes } from '@/entities/chat-pane/lib/formatBytes';
import { formatMessageTime } from '@/entities/chat-pane/lib/formatMessageTime';
import { useAuthenticatedMediaUrl } from '@/entities/chat-pane/lib/useAuthenticatedMediaUrl';
import { useMessageReactionMenu } from '@/entities/chat-pane/lib/useMessageReactionMenu';
import type {
    Message,
    MessageAttachment,
    MessageReaction,
} from '@/entities/message';
import { addReaction, removeReaction } from '@/entities/message';
import { downloadAttachmentFile } from '@/entities/message/api/fetchAttachment';
import type { UserPreview } from '@/entities/user';
import { getUserIdFromAccessToken } from '@/entities/user/model/getUserIdFromAccessToken';
import { getAccessToken } from '@/shared/auth/accessToken';
import { useTranslation } from '@/shared/i18n';
import {
    Avatar,
    Check,
    Checks,
    FileTypeIcon,
    REACTION_EMOJI_IDS,
    ReactionEmoji,
    type ReactionEmojiId,
} from '@/shared/ui';
import styles from './ChatPane.module.css';
import { ReactionMenu } from './ReactionMenu';

interface MessageMetaProps {
    message: Message;
}

interface ChatAttachment {
    chatId: string;
    attachment: MessageAttachment;
}

function isReactionEmojiId(value: string): value is ReactionEmojiId {
    return (REACTION_EMOJI_IDS as readonly string[]).includes(value);
}


export const MessageMeta: FC<MessageMetaProps> = ({ message }) => {
    return (
        <div className={styles.bubbleMeta}>
            <time className={styles.bubbleTime} dateTime={message.createdAt}>
                {formatMessageTime(message.createdAt)}
            </time>
            {message.isMine ? (
                message.isRead ? (
                    <Checks className={styles.bubbleReadStatus} />
                ) : (
                    <Check className={styles.bubbleReadStatus} />
                )
            ) : null}
        </div>
    );
}

const InlineImage: FC<ChatAttachment> = ({
    chatId,
    attachment,
}) => {
    const url = useAuthenticatedMediaUrl(chatId, attachment.id);
    if (!url) {
        return <div className={styles.mediaSkeleton} />;
    }
    return (
        <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className={styles.mediaLink}
        >
            <img
                src={url}
                alt={attachment.fileName ?? ''}
                className={styles.mediaImage}
                draggable={false}
            />
        </a>
    );
}

const InlineVideo: FC<ChatAttachment> = ({
    chatId,
    attachment,
}) => {
    const url = useAuthenticatedMediaUrl(chatId, attachment.id);
    if (!url) {
        return <div className={styles.mediaSkeleton} />;
    }
    return (
        <video
            className={styles.mediaVideo}
            src={url}
            controls
            playsInline
            preload="metadata"
        />
    );
}

const FileCard: FC<ChatAttachment> = ({
    chatId,
    attachment,
}) => {
    const { t } = useTranslation();
    const name = attachment.fileName || t('messenger.attachFile');

    return (
        <button
            type="button"
            className={styles.fileCard}
            onClick={() => {
                void downloadAttachmentFile(chatId, attachment.id, name);
            }}
        >
            <span className={styles.fileIcon}>
                <FileTypeIcon
                    fileName={attachment.fileName}
                    mimeType={attachment.mimeType}
                />
            </span>
            <span className={styles.fileMeta}>
                <span className={styles.fileName}>{name}</span>
                <span className={styles.fileSize}>
                    {formatBytes(attachment.sizeBytes)} ·{' '}
                    {t('messenger.downloadFile')}
                </span>
            </span>
        </button>
    );
}

const ReactionChips: FC<{
    reactions: MessageReaction[];
    ownUserId: string | null;
    userPreviews?: Record<string, UserPreview>;
    onToggle: (reaction: ReactionEmojiId) => void;
}> = ({
    reactions,
    ownUserId,
    userPreviews = {},
    onToggle,
}) => {
    const grouped = useMemo(() => {
        const groups = new Map<
            ReactionEmojiId,
            {
                id: ReactionEmojiId;
                mine: boolean;
                users: MessageReaction[];
            }
        >();

        for (const item of reactions) {
            if (!isReactionEmojiId(item.reaction)) {
                continue;
            }
            const current = groups.get(item.reaction) ?? {
                id: item.reaction,
                mine: false,
                users: [],
            };
            current.users.push(item);
            if (ownUserId && item.userId === ownUserId) {
                current.mine = true;
            }
            groups.set(item.reaction, current);
        }

        return [...groups.values()].map((group) => ({
            ...group,
            users: group.users.toSorted((a, b) =>
                a.createdAt.localeCompare(b.createdAt),
            ),
        }));
    }, [reactions, ownUserId]);

    if (grouped.length === 0) {
        return null;
    }

    const now = Date.now();

    return (
        <div className={styles.reactionChips}>
            {grouped.map((group) => {
                const showAvatars = group.users.length <= 3;
                const visibleUsers = showAvatars ? group.users : [];
                const latestAt = group.users.reduce(
                    (max, user) =>
                        user.createdAt > max ? user.createdAt : max,
                    group.users[0]?.createdAt ?? '',
                );
                const isFresh = group.users.some((user) => {
                    const created = Date.parse(user.createdAt);
                    return Number.isFinite(created) && now - created < 2500;
                });

                return (
                    <button
                        key={`${group.id}-${latestAt}-${group.users.length}`}
                        type="button"
                        className={[
                            styles.reactionChip,
                            group.mine ? styles.reactionChipMine : '',
                            isFresh ? styles.reactionChipFresh : '',
                        ]
                            .filter(Boolean)
                            .join(' ')}
                        onClick={() => onToggle(group.id)}
                    >
                        <ReactionEmoji
                            key={`${group.id}-${latestAt}`}
                            id={group.id}
                            size={26}
                            animated={isFresh}
                        />
                        {showAvatars ? (
                            <span className={styles.reactionChipAvatars}>
                                {visibleUsers.map((user, index) => {
                                    const preview = userPreviews[user.userId];
                                    const avatarFresh = (() => {
                                        const created = Date.parse(
                                            user.createdAt,
                                        );
                                        return (
                                            Number.isFinite(created) &&
                                            now - created < 2500
                                        );
                                    })();
                                    return (
                                        <span
                                            key={`${user.userId}-${user.createdAt}`}
                                            className={[
                                                styles.reactionChipAvatar,
                                                avatarFresh
                                                    ? styles.reactionChipAvatarFresh
                                                    : '',
                                            ]
                                                .filter(Boolean)
                                                .join(' ')}
                                            style={{ zIndex: index + 1 }}
                                        >
                                            <Avatar
                                                src={preview?.avatarUrl}
                                                name={
                                                    preview?.name || user.userId
                                                }
                                                size={22}
                                            />
                                        </span>
                                    );
                                })}
                            </span>
                        ) : (
                            <span className={styles.reactionChipCount}>
                                {group.users.length}
                            </span>
                        )}
                    </button>
                );
            })}
        </div>
    );
}

export const MessageBubble: FC<{
    chatId: string;
    message: Message;
    userPreviews: Record<string, UserPreview>;
    onReactionChange?: (messageId: string, reaction: MessageReaction) => void;
    onReply?: (message: Message) => void;
}> = ({
    chatId,
    message,
    userPreviews,
    onReactionChange,
    onReply,
}) => {
    const { t } = useTranslation();
    const { menuPosition, closeMenu, bubbleProps } = useMessageReactionMenu();
    const spacerRef = useRef<HTMLDivElement>(null);
    const ownUserId = useMemo(() => {
        const token = getAccessToken();
        return token ? getUserIdFromAccessToken(token) : null;
    }, []);

    const hasMedia = message.attachments.some(
        (attachment) =>
            attachment.kind === 'image' || attachment.kind === 'video',
    );

    useEffect(() => {
        if (!menuPosition) {
            return;
        }

        const spacer = spacerRef.current;
        const pane = spacer?.closest(`.${styles.pane}`);
        const messages = spacer?.closest(`.${styles.messages}`);
        const previousOverflowY =
            messages instanceof HTMLElement ? messages.style.overflowY : '';

        pane?.classList.add(styles.paneMessageFocused);
        if (messages instanceof HTMLElement) {
            messages.style.overflowY = 'hidden';
        }

        return () => {
            pane?.classList.remove(styles.paneMessageFocused);
            if (messages instanceof HTMLElement) {
                messages.style.overflowY = previousOverflowY;
            }
        };
    }, [menuPosition]);

    const handleReply = useCallback(() => {
        closeMenu();
        onReply?.(message);
    }, [closeMenu, message, onReply]);

    const handleCopy = useCallback(() => {
        closeMenu();
        void copyToClipboard(message.content);
    }, [closeMenu, message]);

    const handleSelectReaction = useCallback(
        async (reaction: ReactionEmojiId) => {
            closeMenu();
            if (!ownUserId) {
                return;
            }

            const existing = message.reactions.find(
                (item) => item.userId === ownUserId,
            );
            const shouldRemove = existing?.reaction === reaction;

            if (shouldRemove) {
                onReactionChange?.(message.id, {
                    messageId: message.id,
                    userId: ownUserId,
                    reaction: '',
                    createdAt: new Date().toISOString(),
                });
                try {
                    await removeReaction(chatId, message.id, reaction);
                } catch {
                    if (existing) {
                        onReactionChange?.(message.id, existing);
                    }
                }
                return;
            }

            onReactionChange?.(message.id, {
                messageId: message.id,
                userId: ownUserId,
                reaction,
                createdAt: new Date().toISOString(),
            });
            try {
                const next = await addReaction(chatId, message.id, reaction);
                onReactionChange?.(message.id, next);
            } catch {
                if (existing) {
                    onReactionChange?.(message.id, existing);
                } else {
                    onReactionChange?.(message.id, {
                        messageId: message.id,
                        userId: ownUserId,
                        reaction: '',
                        createdAt: new Date().toISOString(),
                    });
                }
            }
        },
        [
            chatId,
            closeMenu,
            message.id,
            message.reactions,
            onReactionChange,
            ownUserId,
        ],
    );

    const bubbleStack = (
        <div
            data-bubble-stack=""
            className={[
                styles.bubbleStack,
                message.isMine
                    ? styles.bubbleStackMine
                    : styles.bubbleStackTheirs,
                menuPosition ? styles.bubbleStackFocused : '',
            ]
                .filter(Boolean)
                .join(' ')}
        >
            <div
                className={[
                    styles.bubble,
                    message.isMine ? styles.bubbleMine : styles.bubbleTheirs,
                    hasMedia ? styles.bubbleMedia : '',
                ]
                    .filter(Boolean)
                    .join(' ')}
                {...(menuPosition ? {} : bubbleProps)}
            >
                {message.replyTo ? (
                    <div className={styles.bubbleReplyTo}>
                        <span className={styles.bubbleReplyToName}>
                            {userPreviews[message.replyTo.senderId]?.name ||
                                message.replyTo.senderId}
                        </span>
                        <span className={styles.bubbleReplyToMessage}>
                            {message.replyTo.content ||
                                t('messenger.attachFile')}
                        </span>
                    </div>
                ) : null}
                {message.attachments.map((attachment) => {
                    if (attachment.kind === 'image') {
                        return (
                            <InlineImage
                                key={attachment.id}
                                chatId={chatId}
                                attachment={attachment}
                            />
                        );
                    }
                    if (attachment.kind === 'video') {
                        return (
                            <InlineVideo
                                key={attachment.id}
                                chatId={chatId}
                                attachment={attachment}
                            />
                        );
                    }
                    if (attachment.kind === 'file') {
                        return (
                            <FileCard
                                key={attachment.id}
                                chatId={chatId}
                                attachment={attachment}
                            />
                        );
                    }
                    return null;
                })}
                {message.content ? (
                    <p className={styles.bubbleText}>{message.content}</p>
                ) : null}
                <MessageMeta message={message} />
            </div>
            <ReactionChips
                reactions={message.reactions}
                ownUserId={ownUserId}
                userPreviews={userPreviews}
                onToggle={(reaction) => {
                    void handleSelectReaction(reaction);
                }}
            />
        </div>
    );

    return (
        <>
            {menuPosition ? (
                <div
                    ref={spacerRef}
                    className={styles.focusSpacer}
                    style={{
                        width: menuPosition.width,
                        height: menuPosition.height,
                    }}
                    aria-hidden
                />
            ) : (
                bubbleStack
            )}
            {menuPosition ? (
                <ReactionMenu
                    position={menuPosition}
                    isMine={message.isMine}
                    onSelect={(reaction) => {
                        void handleSelectReaction(reaction);
                    }}
                    onReply={handleReply}
                    onCopy={handleCopy}
                    onClose={closeMenu}
                >
                    {bubbleStack}
                </ReactionMenu>
            ) : null}
        </>
    );
}
