import { useId, useState, type FC } from 'react';
import { useTranslation } from '@/shared/i18n';
import { Button, ChatDialog, ChatDialogRow, Field, Text } from '@unison-messanger/ui-kit';
import { searchHistory } from './historySearch';
import { useChatHistorySearch } from './useChatHistorySearch';

interface HistorySearchDialogProps {
    chatId: string;
    onClose: () => void;
}

export const HistorySearchDialog: FC<HistorySearchDialogProps> = ({ chatId, onClose }) => {
    const { t, locale } = useTranslation();
    const inputId = useId();
    const [query, setQuery] = useState('');
    const { history, cursor, loaded, loading, error, loadMore } = useChatHistorySearch(chatId);

    const normalized = query.trim();
    const matches = searchHistory(history, normalized, locale);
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
