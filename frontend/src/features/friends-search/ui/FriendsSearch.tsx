'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, useTransition } from 'react';
import { createDirectChat, notifyChatsChanged } from '@/entities/chat';
import { searchUsers, type UserProfile } from '@/entities/user';
import { isApiError } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';
import { Button, Input } from '@/shared/ui';
import { FriendsSearchResultItem } from './FriendsSearchResultItem';
import styles from './FriendsSearch.module.css';

const MIN_QUERY_LENGTH = 2;
const DEBOUNCE_MS = 300;

export function FriendsSearch() {
    const { t } = useTranslation();
    const router = useRouter();
    const [query, setQuery] = useState('');
    const [debouncedQuery, setDebouncedQuery] = useState('');
    const [results, setResults] = useState<UserProfile[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [isSearching, setIsSearching] = useState(false);
    const [openingUserId, setOpeningUserId] = useState<string | null>(null);
    const [, startTransition] = useTransition();

    useEffect(() => {
        const timer = window.setTimeout(() => {
            setDebouncedQuery(query.trim());
        }, DEBOUNCE_MS);

        return () => window.clearTimeout(timer);
    }, [query]);

    useEffect(() => {
        let isCancelled = false;

        const runSearch = async () => {
            if (debouncedQuery.length < MIN_QUERY_LENGTH) {
                setResults([]);
                setError(null);
                setIsSearching(false);
                return;
            }

            setIsSearching(true);
            setError(null);

            try {
                const response = await searchUsers(debouncedQuery);

                if (!isCancelled) {
                    setResults(response.items);
                }
            } catch (searchError) {
                if (!isCancelled) {
                    setResults([]);
                    setError(
                        isApiError(searchError)
                            ? searchError.message
                            : t('messenger.friendsSearchError'),
                    );
                }
            } finally {
                if (!isCancelled) {
                    setIsSearching(false);
                }
            }
        };

        void runSearch();

        return () => {
            isCancelled = true;
        };
    }, [debouncedQuery, t]);

    const handleSelect = async (user: UserProfile) => {
        if (openingUserId) {
            return;
        }

        setOpeningUserId(user.id);
        setError(null);

        try {
            const chat = await createDirectChat(user.id);
            notifyChatsChanged();
            startTransition(() => {
                router.push(`/chats/${chat.id}`);
            });
        } catch (openError) {
            setError(
                isApiError(openError)
                    ? openError.message
                    : t('messenger.friendsStartChatError'),
            );
        } finally {
            setOpeningUserId(null);
        }
    };

    const trimmedQuery = query.trim();
    const showHint = trimmedQuery.length > 0 && trimmedQuery.length < MIN_QUERY_LENGTH;
    const showEmpty =
        !isSearching &&
        !error &&
        debouncedQuery.length >= MIN_QUERY_LENGTH &&
        results.length === 0;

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

            {showHint ? (
                <p className={styles.status}>{t('messenger.friendsSearchMinLength')}</p>
            ) : null}

            {isSearching ? (
                <p className={styles.status}>{t('messenger.friendsSearchLoading')}</p>
            ) : null}

            {showEmpty ? (
                <p className={styles.status}>{t('common.nothingFound')}</p>
            ) : null}

            {results.length > 0 ? (
                <ul className={styles.list} role="list">
                    {results.map((user) => (
                        <li key={user.id}>
                            <FriendsSearchResultItem
                                user={user}
                                disabled={openingUserId !== null}
                                isOpening={openingUserId === user.id}
                                onSelect={() => {
                                    void handleSelect(user);
                                }}
                            />
                        </li>
                    ))}
                </ul>
            ) : null}

            <div className={styles.footer}>
                <Button
                    type="button"
                    variant="secondary"
                    onClick={() => router.push('/')}
                >
                    {t('messenger.backToChats')}
                </Button>
            </div>
        </div>
    );
}
