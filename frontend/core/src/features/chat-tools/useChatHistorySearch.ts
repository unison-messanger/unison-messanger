import { useCallback, useEffect, useRef, useState } from 'react';
import { listMessagePage } from '@/entities/message/api/listMessages';
import { getExpiredMessageIds, nextMessageExpiry, removeMessages, scheduleExpiry } from '@/entities/chat-pane/lib/messageExpiry';
import type { Message } from '@/entities/message';
import { watchHistoryChanges, type HistoryChange } from './historySearch';

export function useChatHistorySearch(chatId: string, { enabled = true, autoLoad = false }: { enabled?: boolean; autoLoad?: boolean } = {}) {
    const [history, setHistory] = useState<Message[]>([]);
    const [cursor, setCursor] = useState<string | null>(null);
    const [loaded, setLoaded] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const request = useRef(0);
    const pendingChanges = useRef<HistoryChange[] | null>(null);
    const abort = useRef<AbortController | null>(null);

    useEffect(() => {
        const version = ++request.current;
        if (!enabled) {
            setHistory([]);
            setCursor(null);
            setLoaded(false);
            setLoading(false);
            setError(false);
            return;
        }
        const controller = new AbortController();
        abort.current = controller;
        setLoading(true);
        setError(false);
        pendingChanges.current = [];
        const unsubscribe = watchHistoryChanges(chatId, change => {
            // A page being decrypted may still contain the previous record.
            pendingChanges.current?.push(change);
            setHistory(change);
        });
        void listMessagePage(chatId, undefined, controller.signal).then(
            ({ messages, nextCursor }) => {
                if (request.current !== version) return;
                const page = applyChanges(messages, pendingChanges.current);
                pendingChanges.current = null;
                setHistory(page);
                setCursor(nextCursor);
                setLoaded(true);
                setLoading(false);
            },
            () => {
                if (request.current !== version) return;
                pendingChanges.current = null;
                setError(true);
                setLoading(false);
            },
        );
        return () => {
            unsubscribe?.();
            controller.abort();
            request.current += 1;
            pendingChanges.current = null;
        };
    }, [chatId, enabled]);

    useEffect(() => {
        const next = nextMessageExpiry(history);
        if (next === null) return;
        return scheduleExpiry(next, () => setHistory((items) =>
            removeMessages(items, getExpiredMessageIds(items)),
        ));
    }, [history]);

    const loadMore = useCallback(async () => {
        if (loading || (loaded && !cursor)) return;
        const version = ++request.current;
        pendingChanges.current = [];
        setLoading(true);
        setError(false);
        try {
            const { messages, nextCursor } = await listMessagePage(chatId, cursor ?? undefined, abort.current?.signal);
            if (request.current !== version) return;
            const page = applyChanges(messages, pendingChanges.current);
            setHistory((items) => [...new Map([...page, ...items].map(item => [item.id, item])).values()]
                .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)));
            setCursor(nextCursor);
            setLoaded(true);
        } catch {
            if (request.current === version) setError(true);
        } finally {
            if (request.current === version) {
                pendingChanges.current = null;
                setLoading(false);
            }
        }
    }, [chatId, cursor, loaded, loading]);

    useEffect(() => {
        if (!enabled || !autoLoad || !loaded || !cursor || loading || error) return;
        // Yield between bounded pages so text entry and result navigation stay responsive.
        const timer = setTimeout(() => { void loadMore(); }, 30);
        return () => clearTimeout(timer);
    }, [enabled, autoLoad, loaded, cursor, loading, error, loadMore]);

    return { history, cursor, loaded, loading, error, loadMore };
}

function applyChanges(messages: Message[], changes: HistoryChange[] | null) {
    const page = changes?.reduce((items, change) => change(items), messages) ?? messages;
    return removeMessages(page, getExpiredMessageIds(page));
}
