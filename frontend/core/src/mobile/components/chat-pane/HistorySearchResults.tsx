import { useMemo, useState, type FC } from 'react';
import { MobileChatSearchResults } from '@unison-messanger/ui-kit';
import type { Message } from '@/entities/message';
import { useUserPreviews, type UserPreview } from '@/entities/user';
import { useTranslation } from '@/shared/i18n';

interface HistorySearchResultsProps {
    messages: Message[];
    loading: boolean;
    error: boolean;
    loadMore?: () => Promise<void>;
    userPreviewSeed: UserPreview[];
    onSelect: (id: string) => void;
}

export const HistorySearchResults: FC<HistorySearchResultsProps> = ({
    messages, loading, error, loadMore, userPreviewSeed, onSelect,
}) => {
    const { t, locale } = useTranslation();
    const [limit, setLimit] = useState(100);
    const shown = useMemo(() => messages.slice(0, limit), [messages, limit]);
    const authorIds = useMemo(() => [...new Set(shown.map(message => message.senderId))], [shown]);
    const users = useUserPreviews(authorIds, userPreviewSeed);
    const dateFormat = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' });
    const hasMore = limit < messages.length || !!loadMore;

    return <MobileChatSearchResults label={t('messenger.searchHistory')}
        items={shown.map(message => ({
            id: message.id,
            author: users[message.senderId]?.name || message.senderId,
            avatarUrl: users[message.senderId]?.avatarUrl,
            text: message.decryptionUnavailable ? t('messenger.encryptedMessageUnavailable')
                : message.content || message.attachments.map(({ fileName }) => fileName).filter(Boolean).join(', ') || t('messenger.attachFile'),
            date: dateFormat.format(new Date(message.createdAt)), dateTime: message.createdAt,
        }))}
        onSelect={onSelect} loading={loading} loadingLabel={t('common.loading')}
        error={error ? t('messenger.historyLoadFailed') : undefined}
        emptyLabel={t('common.nothingFound')}
        onLoadMore={hasMore ? () => { if (limit < messages.length) setLimit(limit + 100); else void loadMore?.(); } : undefined}
        loadMoreLabel={t(error ? 'common.retry' : 'messenger.searchOlderMessages')} />;
};
