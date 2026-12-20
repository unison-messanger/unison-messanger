import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import type { Message } from '@/entities/message';
import { getMessageSearchStats, type MessageSearchStats } from '@/entities/message/api/listMessages';
import { subscribeChatSocket } from '@/shared/api';
import { getAccessToken } from '@/shared/auth';
import { searchHistory } from './historySearch';
import { useChatHistorySearch } from './useChatHistorySearch';

export function useMobileChatSearch(chatId: string, active: boolean, query: string, locale: string, liveMessages: Message[]) {
    const deferredQuery = useDeferredValue(query);
    const textSearch = deferredQuery.trim().length > 0;
    const hasQuery = query.length > 0;
    const history = useChatHistorySearch(chatId, { enabled: active && hasQuery, autoLoad: textSearch });
    const [stats, setStats] = useState<MessageSearchStats | null>(null);
    const [statsError, setStatsError] = useState(false);
    const [listMode, setListMode] = useState(false);
    const [requestedIndex, setRequestedIndex] = useState(0);
    const resetKey = `${chatId}:${active}:${query}`;
    const previousKey = useRef(resetKey);
    if (previousKey.current !== resetKey) {
        previousKey.current = resetKey;
        setRequestedIndex(0);
        if (!active || !hasQuery) setListMode(false);
    }

    useEffect(() => {
        if (!active) return;
        const controller = new AbortController();
        let version = 0;
        let timer: ReturnType<typeof setTimeout> | undefined;
        const refresh = () => {
            const current = ++version;
            void getMessageSearchStats(chatId, controller.signal).then(result => {
                if (controller.signal.aborted || current !== version) return;
                setStats(result);
                setStatsError(false);
                if (timer) clearTimeout(timer);
                if (result.next_expiry_at) {
                    timer = setTimeout(refresh, Math.max(50, Math.min(2147483647, Date.parse(result.next_expiry_at) - Date.now() + 30)));
                }
            }, () => { if (!controller.signal.aborted) setStatsError(true); });
        };
        setStats(null);
        setStatsError(false);
        refresh();
        const token = getAccessToken();
        const unsubscribe = token ? subscribeChatSocket(token, raw => {
            try {
                const event = JSON.parse(raw);
                if (event.data?.room_id === chatId && ['message.created', 'message.deleted', 'room.updated'].includes(event.type)) {
                    if (timer) clearTimeout(timer);
                    timer = setTimeout(refresh, 150);
                }
            } catch { /* Ignore unrelated malformed events. */ }
        }) : undefined;
        return () => { controller.abort(); if (timer) clearTimeout(timer); unsubscribe?.(); };
    }, [chatId, active]);

    const matches = useMemo(() => {
        const items = history.loaded
            ? [...new Map([...history.history, ...liveMessages].map(item => [item.id, item])).values()]
                .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
            : liveMessages;
        const visible = items.filter(item => !item.expiresAt || Date.parse(item.expiresAt) > Date.now());
        return (textSearch ? searchHistory(visible, deferredQuery, locale) : visible).slice().reverse();
    }, [history.loaded, history.history, liveMessages, textSearch, deferredQuery, locale]);
    const complete = history.loaded && !history.cursor && !history.loading && !history.error && query === deferredQuery;
    const total = hasQuery ? textSearch ? matches.length : stats?.total : undefined;
    const index = Math.min(requestedIndex, Math.max(0, matches.length - 1));
    const selected = hasQuery && total !== 0 ? matches[index] : undefined;

    const next = useCallback(() => {
        if (index + 1 < matches.length) setRequestedIndex(index + 1);
        else if (!history.loading && history.cursor) { setRequestedIndex(index + 1); void history.loadMore(); }
    }, [history, index, matches.length]);

    return {
        stats, statsError, matches, complete, total, index, selected, listMode, setListMode,
        loading: history.loading, error: history.error,
        previous: () => setRequestedIndex(Math.max(0, index - 1)), next,
        canPrevious: index > 0,
        canNext: index + 1 < matches.length || (!history.loading && !!history.cursor),
        select: (id: string) => {
            const position = matches.findIndex(message => message.id === id);
            if (position >= 0) setRequestedIndex(position);
        },
        loadMore: history.cursor || history.error ? history.loadMore : undefined,
        partial: textSearch && !complete,
    };
}
