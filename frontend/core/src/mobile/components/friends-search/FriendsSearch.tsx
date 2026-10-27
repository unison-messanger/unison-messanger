import { useState, type FC } from 'react';
import { useNavigate } from 'react-router';
import { useMessengerChats } from '@/features/chat-list';
import { useFriendsSearch, useOpenDirectChat } from '@/features/friends-search';
import { useTranslation } from '@/shared/i18n';
import { Button, Input } from '@/shared/ui';
import { FriendsSearchResultItem } from './FriendsSearchResultItem';
import styles from './FriendsSearch.module.css';

export const FriendsSearch: FC = () => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const [query, setQuery] = useState('');
    const chats = useMessengerChats();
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
        <div className={styles.root}>
            <div className={styles.header}>
                <h1 className={styles.title}>{t('messenger.friendsSearchTitle')}</h1>
                <p className={styles.hint}>{t('messenger.friendsSearchHint')}</p>
            </div>

            <Input
                className={styles.searchInput}
                type="search"
                value={query}
                autoFocus
                autoComplete="off"
                placeholder={t('messenger.friendsSearchPlaceholder')}
                aria-label={t('messenger.friendsSearchPlaceholder')}
                onChange={setQuery}
            />

            {error ? (
                <p className={styles.status} role="alert">
                    {error}
                </p>
            ) : null}

            {isQueryTooShort ? (
                <p className={styles.status}>{t('messenger.friendsSearchMinLength')}</p>
            ) : null}

            {isSearching && !hasAnyResults ? (
                <p className={styles.status}>{t('messenger.friendsSearchLoading')}</p>
            ) : null}

            {showEmpty ? (
                <p className={styles.status}>{t('common.nothingFound')}</p>
            ) : null}

            {hasAnyResults ? (
                <div className={styles.results}>
                    {localChats.length > 0 ? (
                        <section
                            className={styles.section}
                            aria-label={t('messenger.chats')}
                        >
                            <h2 className={styles.sectionTitle}>{t('messenger.chats')}</h2>
                            <ul className={styles.list} role="list">
                                {localChats.map((chat) => (
                                    <li key={chat.id}>
                                        <FriendsSearchResultItem
                                            name={chat.title}
                                            username={chat.peerUsername}
                                            avatarUrl={chat.avatarUrl}
                                            actionLabel={t('messenger.friendsOpenChat')}
                                            disabled={openingUserId !== null}
                                            onSelect={() => navigate(`/chats/${chat.id}`)}
                                        />
                                    </li>
                                ))}
                            </ul>
                        </section>
                    ) : null}

                    {globalUsers.length > 0 ? (
                        <section
                            className={styles.section}
                            aria-label={t('messenger.friendsSearchGlobal')}
                        >
                            <h2 className={styles.sectionTitle}>
                                {t('messenger.friendsSearchGlobal')}
                            </h2>
                            <ul className={styles.list} role="list">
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
            ) : null}

            <div className={styles.footer}>
                <Button
                    type="button"
                    variant="secondary"
                    onClick={() => navigate('/')}
                >
                    {t('messenger.backToChats')}
                </Button>
            </div>
        </div>
    );
}
