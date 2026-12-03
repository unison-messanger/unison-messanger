import { useEffect, useState } from 'react';
import { searchUsers, type UserProfile } from '@/entities/user';
import { normalizeFriendsSearchQuery, FRIENDS_SEARCH_DEBOUNCE_MS } from '@/features/friends-search/lib/friendsSearch';

export function useChatUserSearch(query: string) {
    const normalized = normalizeFriendsSearchQuery(query);
    const [result, setResult] = useState<{ query: string; items: UserProfile[]; failed?: boolean } | null>(null);

    useEffect(() => {
        if (normalized.length < 2) return;
        let active = true;
        const timer = setTimeout(() => {
            void searchUsers(normalized).then(
                ({ items }) => { if (active) setResult({ query: normalized, items }); },
                () => { if (active) setResult({ query: normalized, items: [], failed: true }); },
            );
        }, FRIENDS_SEARCH_DEBOUNCE_MS);
        return () => {
            active = false;
            clearTimeout(timer);
        };
    }, [normalized]);

    return {
        ready: normalized.length >= 2,
        result: result?.query === normalized ? result : null,
    };
}
