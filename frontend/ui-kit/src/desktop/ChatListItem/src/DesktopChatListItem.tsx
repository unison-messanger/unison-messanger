import { cloneElement, type AnchorHTMLAttributes, type FC, type ReactElement } from 'react';
import { Avatar } from '../../../common/Avatar/src';
import { ChatTitle } from '../../../common/ChatTitle/src';
import { ChatPreviewText } from '../../../common/ChatPreviewText/src';
import { ChatTime } from '../../../common/ChatTime/src';
import { UnreadBadge } from '../../../common/UnreadBadge/src';
import styles from './DesktopChatListItem.module.css';

export interface DesktopChatListItemProps {
    link: ReactElement<AnchorHTMLAttributes<HTMLAnchorElement>>;
    title: string;
    avatarUrl?: string | null;
    preview: string;
    dateTime: string;
    time: string;
    unreadCount?: number;
    isActive?: boolean;
}

export const DesktopChatListItem: FC<DesktopChatListItemProps> = ({
    link, title, avatarUrl, preview, dateTime, time, unreadCount = 0, isActive = false,
}) => cloneElement(link, {
    className: [styles.item, isActive ? styles.itemActive : '', link.props.className].filter(Boolean).join(' '),
    'aria-current': isActive ? 'page' : undefined,
    children: <>
        <Avatar src={avatarUrl} name={title} size={48} />
        <div className={styles.body}>
            <div className={styles.topRow}>
                <ChatTitle>{title}</ChatTitle>
                <ChatTime value={dateTime}>{time}</ChatTime>
            </div>
            <div className={styles.bottomRow}>
                <ChatPreviewText>{preview}</ChatPreviewText>
                <UnreadBadge count={unreadCount} />
            </div>
        </div>
    </>,
});
