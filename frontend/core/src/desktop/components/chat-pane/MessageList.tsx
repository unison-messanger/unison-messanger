import {
    findFirstUnreadMessageId,
    isEntryFullyVisible,
    isIncomingUnread,
    pickLatestMessage,
} from '@/entities/chat-pane/lib/readReceipts';
import { useMessageListScroll } from '@/entities/chat-pane/lib/useMessageListScroll';
import type { DeleteMessageScope, Message, MessageReaction } from '@/entities/message';
import { useUserPreviews, type UserPreview } from '@/entities/user';
import { useEffect, useMemo, useRef, type FC } from 'react';
import { DesktopMessageList } from '@unison-messanger/ui-kit';
import { MessageBubble } from './MessageBubble';

interface MessageListProps {
    chatId: string;
    messages: Message[];
    lastReadAt: string | null;
    canInitialScroll: boolean;
    userPreviewSeed?: UserPreview[];
    onIncomingFullyVisible: (message: Message) => void;
    onReactionChange?: (messageId: string, reaction: MessageReaction) => void;
    onReply?: (message: Message) => void;
    onEdit?: (message: Message) => void;
    showAuthor?: boolean;
    onDelete: (messageId: string, scope: DeleteMessageScope) => void;
    deleteForEveryoneLabel?: string;
}

export const MessageList: FC<MessageListProps> = ({
    chatId,
    messages,
    lastReadAt,
    canInitialScroll,
    userPreviewSeed = [],
    onIncomingFullyVisible,
    onReactionChange,
    onReply,
    onEdit,
    showAuthor,
    onDelete,
    deleteForEveryoneLabel,
}) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const messageRefs = useRef(new Map<string, HTMLDivElement>());
    const onVisibleRef = useRef(onIncomingFullyVisible);
    onVisibleRef.current = onIncomingFullyVisible;

    const previewUserIds = useMemo(() => {
        const ids: string[] = [];
        for (const message of messages) {
            if (showAuthor && !message.isMine) ids.push(message.senderId);
            for (const reaction of message.reactions) {
                ids.push(reaction.userId);
            }
            if (message.replyTo) {
                ids.push(message.replyTo.senderId);
            }
        }
        return ids;
    }, [messages, showAuthor]);

    const userPreviews = useUserPreviews(previewUserIds, userPreviewSeed);

    const firstUnreadId = useMemo(
        () => findFirstUnreadMessageId(messages, lastReadAt),
        [messages, lastReadAt],
    );

    useMessageListScroll(
        chatId,
        messages,
        firstUnreadId,
        canInitialScroll,
        containerRef,
        messageRefs,
    );

    useEffect(() => {
        const root = containerRef.current;
        if (!root) {
            return;
        }

        const visibleUnread = new Map<string, Message>();

        const reportLatestVisible = () => {
            const latest = pickLatestMessage(visibleUnread.values());
            if (latest) {
                onVisibleRef.current(latest);
            }
        };

        const observer = new IntersectionObserver(
            (entries) => {
                for (const entry of entries) {
                    const messageId = (entry.target as HTMLElement).dataset
                        .messageId;
                    if (!messageId) {
                        continue;
                    }

                    const message = messages.find(
                        (item) => item.id === messageId,
                    );
                    if (!message || !isIncomingUnread(message, lastReadAt)) {
                        visibleUnread.delete(messageId);
                        continue;
                    }

                    if (isEntryFullyVisible(entry)) {
                        visibleUnread.set(messageId, message);
                    } else {
                        visibleUnread.delete(messageId);
                    }
                }
                reportLatestVisible();
            },
            {
                root,
                threshold: [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1],
            },
        );

        for (const message of messages) {
            if (!isIncomingUnread(message, lastReadAt)) {
                continue;
            }
            const element = messageRefs.current.get(message.id);
            if (element) {
                observer.observe(element);
            }
        }

        return () => {
            observer.disconnect();
        };
    }, [messages, lastReadAt]);

    return (
        <DesktopMessageList
            ref={containerRef}
            onItemRef={(id, node) => {
                if (node) messageRefs.current.set(id, node);
                else messageRefs.current.delete(id);
            }}
            items={messages.map((message, index) => ({
                id: message.id,
                isMine: message.isMine,
                content: <MessageBubble
                    chatId={chatId}
                    message={message}
                    hasTail={messages[index + 1]?.senderId !== message.senderId}
                    userPreviews={userPreviews}
                    onReactionChange={onReactionChange}
                    onReply={onReply}
                    onEdit={onEdit}
                    showAuthor={showAuthor && messages[index - 1]?.senderId !== message.senderId}
                    onDelete={onDelete}
                    deleteForEveryoneLabel={deleteForEveryoneLabel}
                />,
            }))}
        />
    );
};
