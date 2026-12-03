import type { FC, HTMLAttributes, ReactNode } from 'react';
import { Check } from '../../Check/src';
import { Checks } from '../../Checks/src';
import { Text } from '../../Text/src';
import styles from './MessageBubble.module.css';

export interface MessageBubbleProps {
    isMine: boolean;
    content?: string;
    createdAt: string;
    timeLabel: string;
    authorLabel?: string;
    editedLabel?: string;
    expiresLabel?: string;
    isRead?: boolean;
    hasTail?: boolean;
    replyTo?: { author: string; content: string };
    attachments?: ReactNode;
    hasMedia?: boolean;
    reactions?: ReactNode;
    focused?: boolean;
    interactionProps?: HTMLAttributes<HTMLDivElement>;
}

export const MessageBubble: FC<MessageBubbleProps> = ({ isMine, content, createdAt, timeLabel, authorLabel, editedLabel, expiresLabel, isRead, hasTail = true, replyTo, attachments, hasMedia, reactions, focused, interactionProps }) => (
    <div data-bubble-stack="" className={[styles.bubbleStack, isMine ? styles.bubbleStackMine : styles.bubbleStackTheirs, focused ? styles.bubbleStackFocused : ''].filter(Boolean).join(' ')}>
        <div className={[styles.bubble, isMine ? styles.bubbleMine : styles.bubbleTheirs, hasTail ? styles.bubbleWithTail : '', hasMedia ? styles.bubbleMedia : ''].filter(Boolean).join(' ')} {...interactionProps}>
            {authorLabel ? <Text as="p" rows={1} className={styles.author}>{authorLabel}</Text> : null}
            {replyTo ? <div className={styles.bubbleReplyTo}>
                <Text rows={1} className={styles.bubbleReplyToName}>{replyTo.author}</Text>
                <Text rows={1} className={styles.bubbleReplyToMessage}>{replyTo.content}</Text>
            </div> : null}
            {attachments}
            <Text as="p" className={styles.bubbleText}>
                {content}
                <span className={styles.bubbleMeta}>
                    {expiresLabel ? <Text className={styles.bubbleTime}>{expiresLabel}</Text> : null}
                    {editedLabel ? <Text className={styles.bubbleTime}>{editedLabel}</Text> : null}
                    <Text as="time" className={styles.bubbleTime} dateTime={createdAt}>{timeLabel}</Text>
                    {isMine ? isRead ? <Checks className={styles.bubbleReadStatus} /> : <Check className={styles.bubbleReadStatus} /> : null}
                </span>
            </Text>
        </div>
        {reactions}
    </div>
);
