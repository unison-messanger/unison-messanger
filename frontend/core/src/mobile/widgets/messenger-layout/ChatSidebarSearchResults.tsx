import type { Chat } from '@/entities/chat';
import { ChatListItem } from '../../components/chat-list';
import { FriendsSearchResultItem } from '../../components/friends-search/FriendsSearchResultItem';
import { useFriendsSearch, useOpenDirectChat } from '@/features/friends-search';
import { useTranslation } from '@/shared/i18n';
import styles from './ChatSidebarParts.module.css';
import { type FC } from 'react';

interface ChatSidebarSearchResultsProps {
    query: string;
    chats: Chat[];
    activeChatId: string | null;
}

export const ChatSidebarSearchResults: FC<ChatSidebarSearchResultsProps> = ({
    query,
    chats,
    activeChatId,
}) => {
    const { t } = useTranslation();
    const {
        localChats,
        globalUsers,
        isSearching,
        error: searchError,
        isQueryTooShort,
        isQueryActive,
        hasAnyResults,
    } = useFriendsSearch(query, chats);
    const { openingUserId, openError, openChatWithUser } = useOpenDirectChat();
    const error = openError ?? searchError;
    const showEmpty = isQueryActive && !isSearching && !error && !hasAnyResults;

    return (
        <div className={styles.searchResults}>
            {error ? (
                <p className={styles.searchStatus} role="alert">
                    {error}
                </p>
            ) : null}

            {isQueryTooShort ? (
                <p className={styles.searchStatus}>{t('messenger.friendsSearchMinLength')}</p>
            ) : null}

            {isSearching && !hasAnyResults ? (
                <p className={styles.searchStatus}>{t('messenger.friendsSearchLoading')}</p>
            ) : null}

            {showEmpty ? (
                <p className={styles.searchStatus}>{t('common.nothingFound')}</p>
            ) : null}

            {localChats.length > 0 ? (
                <section className={styles.searchSection} aria-label={t('messenger.chats')}>
                    <h2 className={styles.searchSectionTitle}>{t('messenger.chats')}</h2>
                    <ul className={styles.searchList} role="list">
                        {localChats.map((chat) => (
                            <li key={chat.id}>
                                <ChatListItem
                                    chat={chat}
                                    isActive={chat.id === activeChatId}
                                />
                            </li>
                        ))}
                    </ul>
                </section>
            ) : null}

            {globalUsers.length > 0 ? (
                <section
                    className={styles.searchSection}
                    aria-label={t('messenger.friendsSearchGlobal')}
                >
                    <h2 className={styles.searchSectionTitle}>
                        {t('messenger.friendsSearchGlobal')}
                    </h2>
                    <ul className={styles.searchList} role="list">
                        {globalUsers.map((user) => (
                            <li key={user.id}>
                                <FriendsSearchResultItem
                                    name={user.displayName || user.username}
                                    username={user.username}
                                    avatarUrl={user.avatar}
                                    actionLabel={t('messenger.friendsStartChat')}
                                    disabled={openingUserId !== null}
                                    isOpening={openingUserId === user.id}
                                    onSelect={() => {
                                        void openChatWithUser(user.id);
                                    }}
                                />
                            </li>
                        ))}
                    </ul>
                </section>
            ) : null}
        </div>
    );
}
