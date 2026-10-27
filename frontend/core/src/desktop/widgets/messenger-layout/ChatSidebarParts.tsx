import { type ReactNode, type FC } from 'react';
import type { UserProfile } from '@/entities/user';
import { useTranslation } from '@/shared/i18n';
import { Avatar, Bookmark, Button, Dropdown, DropdownItem, Input, Menu, Search } from '@/shared/ui';

import styles from './ChatSidebarParts.module.css';

interface ChatSidebarHeaderProps {
    profile: UserProfile;
    onOpenProfile: () => void;
    searchQuery: string;
    onSearchQueryChange: (value: string) => void;
}

export const ChatSidebarHeader: FC<ChatSidebarHeaderProps> = ({
    profile,
    onOpenProfile,
    searchQuery,
    onSearchQueryChange,
}) => {
    const { t } = useTranslation();
    const isLoggingOut = false;

    return (
        <header className={styles.sidebarHeader}>
            <Dropdown
                trigger={
                    <Button
                        type="button"
                        variant="ghost"
                        className={styles.menuButton}
                    >
                        <Menu />
                    </Button>
                }
            >
                <DropdownItem
                    className={styles.menuDropdownItem}
                    disabled={isLoggingOut}
                    onClick={onOpenProfile}
                >
                    <span className={styles.menuDropdownIcon}>
                        <Avatar src={profile.avatar} alt={profile.displayName} size={24} />
                    </span>
                    <span className={styles.menuDropdownLabel}>{profile.displayName}</span>
                </DropdownItem>
                <div className={styles.menuDropdownDivider} role="separator" />
                <DropdownItem className={styles.menuDropdownItem}>
                    <span className={styles.menuDropdownIcon}>
                        <Bookmark />
                    </span>
                    <span className={styles.menuDropdownLabel}>{t('messenger.favoriteMessages')}</span>
                </DropdownItem>
            </Dropdown>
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
