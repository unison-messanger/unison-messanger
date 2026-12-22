import { useEffect, useMemo, useState } from 'react';
import type { Chat } from '@/entities/chat';
import { getUserIdFromAccessToken, searchUsers, type UserProfile } from '@/entities/user';
import { isApiError } from '@/shared/api';
import { getAccessToken } from 'auth/client';
import { useTranslation } from '@/shared/i18n';
import {
    excludeKnownChatUsers,
    filterChatsByFriendsSearchQuery,
    FRIENDS_SEARCH_DEBOUNCE_MS,
    isFriendsSearchQueryReady,
    normalizeFriendsSearchQuery,
} from './friendsSearch';

export function useFriendsSearch(query: string, chats: Chat[]) {
    const { t } = useTranslation();
    const [attempt, setAttempt] = useState(0);
    const [debouncedQuery, setDebouncedQuery] = useState(query);
    const [fetchedUsers, setFetchedUsers] = useState<UserProfile[]>([]);
    const [isFetching, setIsFetching] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            setDebouncedQuery(query);
        }, FRIENDS_SEARCH_DEBOUNCE_MS);

        return () => window.clearTimeout(timer);
    }, [query]);

    useEffect(() => {
        let cancelled = false;

        const runSearch = async () => {
            if (!isFriendsSearchQueryReady(debouncedQuery)) {
                setFetchedUsers([]);
                setError(null);
                setIsFetching(false);
                return;
            }

            setIsFetching(true);
            setError(null);

            try {
                const response = await searchUsers(
                    normalizeFriendsSearchQuery(debouncedQuery),
                );

                if (!cancelled) {
                    setFetchedUsers(response.items);
                }
            } catch (searchError) {
                if (!cancelled) {
                    setFetchedUsers([]);
                    setError(
                        isApiError(searchError)
                            ? searchError.message
                            : t('messenger.friendsSearchError'),
                    );
                }
            } finally {
                if (!cancelled) {
                    setIsFetching(false);
                }
            }
        };

        void runSearch();

        return () => {
            cancelled = true;
        };
    }, [debouncedQuery, t, attempt]);

    const ownUserId = useMemo(() => {
        const token = getAccessToken();
        return token ? getUserIdFromAccessToken(token) : null;
    }, []);

    const localChats = useMemo(
        () => filterChatsByFriendsSearchQuery(chats, query),
        [chats, query],
    );

    const normalizedQuery = normalizeFriendsSearchQuery(query);
    const normalizedDebouncedQuery = normalizeFriendsSearchQuery(debouncedQuery);
    const queryReady = isFriendsSearchQueryReady(query);
    const debounceCaughtUp = normalizedQuery === normalizedDebouncedQuery;

    const globalUsers = useMemo(() => {
        if (!queryReady || !debounceCaughtUp) {
            return [];
        }

        return excludeKnownChatUsers(fetchedUsers, chats, ownUserId);
    }, [queryReady, debounceCaughtUp, fetchedUsers, chats, ownUserId]);

    return {
        retry: () => setAttempt(value => value + 1),
        localChats,
        globalUsers,
        isSearching: queryReady && (!debounceCaughtUp || isFetching),
        error: queryReady && debounceCaughtUp ? error : null,
        isQueryTooShort: query.trim().length > 0 && !queryReady,
        isQueryActive: queryReady,
        hasAnyResults: localChats.length > 0 || globalUsers.length > 0,
    };
}
