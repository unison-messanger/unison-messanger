import { copyToClipboard } from '@/entities/chat-pane/lib/copyToClipboard';
import type { Chat } from '@/entities/chat';
import { getMessageMenuActions } from '@/entities/chat-pane/lib/getMessageMenuActions';
import { formatBytes } from '@/entities/chat-pane/lib/formatBytes';
import { formatMessageTime } from '@/entities/chat-pane/lib/formatMessageTime';
import { reactionLabelKeys } from '@/entities/chat-pane/lib/reactionLabelKeys';
import { useAuthenticatedMediaUrl } from '@/entities/chat-pane/lib/useAuthenticatedMediaUrl';
import { useMessageReactionMenu } from '@/entities/chat-pane/lib/useMessageReactionMenu';
import { addReaction, removeReaction, type DeleteMessageScope, type Message, type MessageAttachment as Attachment, type MessageReaction } from '@/entities/message';
import { downloadAttachmentFile } from '@/entities/message/api/fetchAttachment';
import type { UserPreview } from '@/entities/user';
import { getUserIdFromAccessToken } from '@/entities/user/model/getUserIdFromAccessToken';
import { getAccessToken } from 'auth/client';
import { useTranslation } from '@/shared/i18n';
import { MessageBubble as MessageBubbleView, MessageAttachment, MessageReactions, REACTION_EMOJI_IDS, type MessageReactionItem, type ReactionEmojiId } from '@unison-messanger/ui-kit';
import { useCallback, useMemo, type FC } from 'react';
import { ReactionMenu } from './ReactionMenu';

const AttachmentContent: FC<{ chatId: string; attachment: Attachment }> = ({ chatId, attachment }) => {
    const { t } = useTranslation();
    const src = useAuthenticatedMediaUrl(chatId, attachment.kind === 'image' || attachment.kind === 'video' ? attachment.id : undefined, attachment.encryption, attachment.mimeType);
    if (attachment.kind !== 'image' && attachment.kind !== 'video' && attachment.kind !== 'file') return null;
    const fileName = attachment.fileName || t('messenger.attachFile');
    return <MessageAttachment kind={attachment.kind} src={src} fileName={fileName} mimeType={attachment.mimeType} secondaryText={`${formatBytes(attachment.sizeBytes)} · ${t('messenger.downloadFile')}`} onDownload={() => { void downloadAttachmentFile(chatId, attachment.id, fileName, attachment.encryption); }} />;
};

export const MessageBubble: FC<{
    chat: Chat;
    message: Message;
    hasTail?: boolean;
    searchQuery?: string;
    userPreviews: Record<string, UserPreview>;
    onReactionChange?: (messageId: string, reaction: MessageReaction) => void;
    onReply?: (message: Message) => void;
    onEdit?: (message: Message) => void;
    showAuthor?: boolean;
    onDelete: (messageId: string, scope: DeleteMessageScope) => void;
}> = ({ chat, message, hasTail, searchQuery, userPreviews, onReactionChange, onReply, onEdit, showAuthor, onDelete }) => {
    const chatId = chat.id;
    const { t } = useTranslation();
    const { menuPosition, closeMenu, bubbleProps } = useMessageReactionMenu();
    const ownUserId = useMemo(() => {
        const token = getAccessToken();
        return token ? getUserIdFromAccessToken(token) : null;
    }, []);
    const reactions = useMemo((): MessageReactionItem[] => {
        const grouped = new Map<ReactionEmojiId, MessageReaction[]>();
        for (const item of message.reactions) {
            if (!(REACTION_EMOJI_IDS as readonly string[]).includes(item.reaction)) continue;
            const id = item.reaction as ReactionEmojiId;
            const group = grouped.get(id) ?? [];
            group.push(item);
            grouped.set(id, group);
        }
        const now = Date.now();
        const isFresh = (createdAt: string) => {
            const time = Date.parse(createdAt);
            return Number.isFinite(time) && now - time < 2500;
        };
        return [...grouped].map(([id, group]) => {
            const users = group.slice().sort((a, b) => a.createdAt.localeCompare(b.createdAt));
            const latestAt = users[users.length - 1]?.createdAt ?? '';
            return {
                id,
                label: t(reactionLabelKeys[id]),
                count: users.length,
                mine: users.some(user => user.userId === ownUserId),
                fresh: users.some(user => isFresh(user.createdAt)),
                animationKey: `${latestAt}-${users.length}`,
                avatars: users.length <= 3 ? users.map(user => ({ id: `${user.userId}-${user.createdAt}`, name: userPreviews[user.userId]?.name || user.userId, src: userPreviews[user.userId]?.avatarUrl, fresh: isFresh(user.createdAt) })) : undefined,
            };
        });
    }, [message.reactions, ownUserId, t, userPreviews]);

    const handleReply = useCallback(() => {
        closeMenu();
        onReply?.(message);
    }, [closeMenu, message, onReply]);

    const handleCopy = useCallback(() => {
        closeMenu();
        void copyToClipboard(message.content);
    }, [closeMenu, message]);

    const handleDelete = (scope: DeleteMessageScope) => {
        closeMenu();
        onDelete(message.id, scope);
    };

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

    const bubble = <MessageBubbleView
        searchQuery={message.decryptionUnavailable ? undefined : searchQuery}
        isMine={message.isMine}
        hasTail={hasTail}
        content={message.decryptionUnavailable ? t('messenger.encryptedMessageUnavailable') : message.content}
        authorLabel={showAuthor && !message.isMine ? (userPreviews[message.senderId]?.name ?? message.senderId) : undefined}
        editedLabel={message.editedAt ? t('messenger.editedMessage') : undefined}
        expiresLabel={message.expiresAt ? t('messenger.disappearingMessage') : undefined}
        createdAt={message.createdAt}
        timeLabel={formatMessageTime(message.createdAt)}
        isRead={message.isRead}
        replyTo={message.replyTo ? { author: userPreviews[message.replyTo.senderId]?.name || message.replyTo.senderId, content: message.replyTo.decryptionUnavailable
            ? t('messenger.encryptedMessageUnavailable') : (message.replyTo.content || t('messenger.attachFile')) } : undefined}
        attachments={message.attachments.map(attachment => <AttachmentContent key={attachment.id} chatId={chatId} attachment={attachment} />)}
        hasMedia={message.attachments.some(attachment => attachment.kind === 'image' || attachment.kind === 'video')}
        reactions={<MessageReactions items={reactions} onToggle={reaction => { void handleSelectReaction(reaction); }} />}
        focused={Boolean(menuPosition)}
        interactionProps={menuPosition ? undefined : bubbleProps}
    />;
    if (!menuPosition) return bubble;
    const { canEdit, deleteForEveryoneLabel } = getMessageMenuActions(chat, ownUserId, message, t);
    return (
        <ReactionMenu
            position={menuPosition}
            isMine={message.isMine}
            onSelect={reaction => { void handleSelectReaction(reaction); }}
            onReply={message.decryptionUnavailable ? undefined : handleReply}
            onEdit={canEdit && onEdit ? () => {
                closeMenu();
                onEdit(message);
            } : undefined}
            onCopy={message.decryptionUnavailable ? undefined : handleCopy}
            onDeleteForMe={() => handleDelete('self')}
            deleteForEveryone={deleteForEveryoneLabel ? {
                label: deleteForEveryoneLabel,
                onSelect: () => handleDelete('everyone'),
            } : undefined}
            onClose={closeMenu}
        >
            {bubble}
        </ReactionMenu>
    );
};
