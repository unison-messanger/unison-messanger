import type { PeerPresence } from '@/entities/chat-pane/model/types';
import { useTranslation } from '@/shared/i18n';
import { Avatar, ChevronLeft } from '@/shared/ui';
import clsx from 'clsx';
import { Link } from 'react-router';
import { ChatHeaderIndicator } from '../ChatHeaderIndicator';
import styles from './ChatHeader.module.css';
import { type FC } from 'react';

interface ChatHeaderProps {
    title: string;
    avatarUrl: string | null;
    presence: PeerPresence | null;
}

export const ChatHeader: FC<ChatHeaderProps> = ({ title, avatarUrl, presence }) => {
    const { t } = useTranslation();

    return (
        <header
            onContextMenu={(e) => e.preventDefault()}
            className={styles.header}
        >
            <Link
                to="/"
                type="button"
                className={clsx(styles.headerBackLink, 'liquidglass')}
                aria-label={t('messenger.backToChats')}
            >
                <ChevronLeft width={28} height={28} />
            </Link>
            <div className={clsx(styles.headerMeta, 'liquidglass')}>
                <h2 className={styles.headerTitle}>{title}</h2>
                <ChatHeaderIndicator presence={presence} />
            </div>
            <div className={clsx(styles.headerAvatar, 'liquidglass')}>
                <Avatar src={avatarUrl} name={title} size={50} />
            </div>
        </header>
    );
}
