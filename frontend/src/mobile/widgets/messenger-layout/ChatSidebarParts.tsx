import { type ReactNode, type FC } from 'react';
import type { UserProfile } from '@/entities/user';
import { useTranslation } from '@/shared/i18n';
import { Input, Search } from '@/shared/ui';
import styles from './ChatSidebarParts.module.css';

interface ChatSidebarHeaderProps {
    profile: UserProfile;
    onOpenProfile: () => void;
    searchQuery: string;
    onSearchQueryChange: (value: string) => void;
}

export const ChatSidebarHeader: FC<ChatSidebarHeaderProps> = ({
    searchQuery,
    onSearchQueryChange,
}) => {
    const { t } = useTranslation();

    return (
        <header className={styles.sidebarHeader}>
            <div className={styles.searchInput}>
                <span className={styles.searchIcon}>
                    <Search width={18} height={18} />
                </span>
                <Input
                    type="search"
                    name="chat-search"
                    id="chat-search"
                    value={searchQuery}
                    onChange={onSearchQueryChange}
                    placeholder={t('messenger.chatSearchPlaceholder')}
                    aria-label={t('messenger.chatSearchPlaceholder')}
                />
            </div>
        </header>
    );
}

interface EmptyChatListProps {
    action?: ReactNode;
}

export const EmptyChatList: FC<EmptyChatListProps> = ({ action }) => {
    const { t } = useTranslation();

    return (
        <div className={styles.emptyList}>
            <h2 className={styles.emptyTitle}>{t('messenger.startConversation')}</h2>
            <p className={styles.emptyHint}>{t('messenger.startConversationHint')}</p>
            {action}
        </div>
    );
}

export const EmptyChatPane: FC = () => {
    const { t } = useTranslation();

    return (
        <div className={styles.emptyPane}>
            <h2 className={styles.emptyTitle}>{t('messenger.selectChat')}</h2>
            <p className={styles.emptyHint}>{t('messenger.selectChatHint')}</p>
        </div>
    );
}
