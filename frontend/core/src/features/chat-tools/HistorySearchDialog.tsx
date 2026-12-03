import { useEffect, useId, useRef, useState, type FC } from 'react';
import { listMessagePage } from '@/entities/message/api/listMessages';
import { getExpiredMessageIds, nextMessageExpiry, removeMessages, scheduleExpiry } from '@/entities/chat-pane/lib/messageExpiry';
import type { Message } from '@/entities/message';
import { useTranslation } from '@/shared/i18n';
import { Button, ChatDialog, ChatDialogRow, Field, Text } from '@unison-messanger/ui-kit';

interface HistorySearchDialogProps {
    chatId: string;
    onClose: () => void;
}

export const HistorySearchDialog: FC<HistorySearchDialogProps> = ({ chatId, onClose }) => {
    const { t, locale } = useTranslation();
    const inputId = useId();
    const [query, setQuery] = useState('');
    const [history, setHistory] = useState<Message[]>([]);
    const [cursor, setCursor] = useState<string | null>(null);
    const [loaded, setLoaded] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const request = useRef(0);

    useEffect(() => {
        const version = ++request.current;
        void listMessagePage(chatId).then(
            ({ messages, nextCursor }) => {
                if (request.current !== version) return;
                setHistory(removeMessages(messages, getExpiredMessageIds(messages)));
                setCursor(nextCursor);
                setLoaded(true);
                setLoading(false);
            },
            () => {
                if (request.current !== version) return;
                setError(true);
                setLoading(false);
            },
        );
        return () => { request.current += 1; };
    }, [chatId]);

    useEffect(() => {
        const next = nextMessageExpiry(history);
        if (next === null) return;
        return scheduleExpiry(next, () => setHistory((items) =>
            removeMessages(items, getExpiredMessageIds(items)),
        ));
    }, [history]);

    const loadMore = async () => {
        if (loading || (loaded && !cursor)) return;
        const version = ++request.current;
        setLoading(true);
        setError(false);
        try {
            const { messages, nextCursor } = await listMessagePage(chatId, cursor ?? undefined);
            if (request.current !== version) return;
            setHistory((items) => {
                const merged = [...messages, ...items];
                return removeMessages(merged, getExpiredMessageIds(merged));
            });
            setCursor(nextCursor);
            setLoaded(true);
        } catch {
            if (request.current === version) setError(true);
        } finally {
            if (request.current === version) setLoading(false);
        }
    };

    const normalized = query.trim().toLocaleLowerCase(locale);
    const matches = normalized ? history.filter(({ content, attachments, expiresAt, decryptionUnavailable }) =>
        !decryptionUnavailable && (!expiresAt || Date.parse(expiresAt) > Date.now()) &&
        (content.toLocaleLowerCase(locale).includes(normalized) ||
            attachments.some(({ fileName }) => fileName?.toLocaleLowerCase(locale).includes(normalized)))) : [];
    const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });

    return (
        <ChatDialog title={t('messenger.searchHistory')} closeLabel={t('common.close')} onClose={onClose}>
            <Field id={inputId} name="history-search" type="search" label={t('messenger.searchMessages')}
                value={query} onChange={setQuery} autoComplete="off" autoFocus />
            {loading ? <Text role="status">{t('common.loading')}</Text> : null}
            {error ? <Text role="alert">{t('messenger.historyLoadFailed')}</Text> : null}
            {!!normalized && loaded && !loading && matches.length === 0 ? (
                <Text role="status">{t(cursor ? 'messenger.noMatchesInLoadedHistory' : 'common.nothingFound')}</Text>
            ) : null}
            {matches.slice().reverse().map((message) => (
                <ChatDialogRow key={message.id}
                    title={message.content || message.attachments.map(({ fileName }) => fileName).filter(Boolean).join(', ') || t('messenger.attachFile')}
                    detail={dateFormat.format(new Date(message.createdAt))} />
            ))}
            {!loading && (error || (cursor && normalized)) ? (
                <Button variant="secondary" onClick={() => { void loadMore(); }}>
                    <Text>{t(error ? 'common.retry' : 'messenger.searchOlderMessages')}</Text>
                </Button>
            ) : null}
        </ChatDialog>
    );
};
