import type { PeerPresence } from '@/entities/chat-pane/model/types';
import { useTranslation } from '@/shared/i18n';
import { Avatar, ChevronLeft } from '@/shared/ui';
import { ChatHeaderIndicator } from '../ChatHeaderIndicator';
import { Link } from 'react-router';
import styles from './ChatHeader.module.css';

interface ChatHeaderProps {
    title: string;
    avatarUrl: string | null;
    presence: PeerPresence | null;
}

export function ChatHeader({ title, avatarUrl, presence }: ChatHeaderProps) {
    const { t } = useTranslation();

    return (
        <header className={styles.header}>
            <Link
                to="/"
                className={styles.backLink}
                aria-label={t('messenger.backToChats')}
            >
                <ChevronLeft width={20} height={20} />
            </Link>
            <Avatar src={avatarUrl} name={title} size={40} />
            <div className={styles.headerMeta}>
                <h2 className={styles.headerTitle}>{title}</h2>
                <ChatHeaderIndicator presence={presence} />
            </div>
        </header>
    );
}
