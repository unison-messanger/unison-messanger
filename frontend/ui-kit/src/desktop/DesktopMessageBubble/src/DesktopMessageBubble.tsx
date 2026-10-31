import type { FC, HTMLAttributes, ReactNode } from 'react';
import { Check } from '../../../common/Check/src';
import { Checks } from '../../../common/Checks/src';
import { Text } from '../../../common/Text/src';
import styles from './DesktopMessageBubble.module.css';

export interface DesktopMessageBubbleProps {
    isMine: boolean;
    content?: string;
    createdAt: string;
    timeLabel: string;
    isRead?: boolean;
    replyTo?: { author: string; content: string };
    attachments?: ReactNode;
    hasMedia?: boolean;
    reactions?: ReactNode;
    focused?: boolean;
    interactionProps?: HTMLAttributes<HTMLDivElement>;
}

export const DesktopMessageBubble: FC<DesktopMessageBubbleProps> = ({ isMine, content, createdAt, timeLabel, isRead, replyTo, attachments, hasMedia, reactions, focused, interactionProps }) => (
    <div data-bubble-stack="" className={[styles.bubbleStack, isMine ? styles.bubbleStackMine : styles.bubbleStackTheirs, focused ? styles.bubbleStackFocused : ''].filter(Boolean).join(' ')}>
        <div className={[styles.bubble, isMine ? styles.bubbleMine : styles.bubbleTheirs, hasMedia ? styles.bubbleMedia : ''].filter(Boolean).join(' ')} {...interactionProps}>
            {replyTo ? <div className={styles.bubbleReplyTo}>
                <Text rows={1} className={styles.bubbleReplyToName}>{replyTo.author}</Text>
                <Text rows={1} className={styles.bubbleReplyToMessage}>{replyTo.content}</Text>
            </div> : null}
            {attachments}
            {content ? <Text as="p" className={styles.bubbleText}>{content}</Text> : null}
            <div className={styles.bubbleMeta}>
                <Text as="time" className={styles.bubbleTime} dateTime={createdAt}>{timeLabel}</Text>
                {isMine ? isRead ? <Checks className={styles.bubbleReadStatus} /> : <Check className={styles.bubbleReadStatus} /> : null}
            </div>
        </div>
        {reactions}
    </div>
);
