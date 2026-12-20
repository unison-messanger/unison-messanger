import { Button } from '../../../common/Button/src';
import { Text } from '../../../common/Text/src';
import { Avatar } from '../../../common/Avatar/src';
import styles from './MobileChatSearchResults.module.css';

export interface MobileChatSearchResult {
    id: string;
    text: string;
    date: string;
    dateTime: string;
    author?: string;
    avatarUrl?: string | null;
}

export interface MobileChatSearchResultsProps {
    label: string;
    items: MobileChatSearchResult[];
    loading?: boolean;
    loadingLabel: string;
    error?: string;
    emptyLabel?: string;
    loadMoreLabel?: string;
    onLoadMore?: () => void;
    onSelect?: (id: string) => void;
}

export function MobileChatSearchResults({
    label, items, loading = false, loadingLabel, error, emptyLabel, loadMoreLabel, onLoadMore, onSelect,
}: MobileChatSearchResultsProps) {
    return (
        <section className={`${styles.results} liquidglass`} role="region" aria-label={label} aria-busy={loading}>
            {items.map(item => (
                <Button key={item.id} variant="ghost" className={styles.result} onClick={() => onSelect?.(item.id)}>
                    {item.author ? <Avatar size={44} name={item.author} src={item.avatarUrl} /> : null}
                    <div className={styles.body}>
                        {item.author ? <Text className={styles.author} rows={1}>{item.author}</Text> : null}
                        <Text as="p" className={styles.message} rows={2}>{item.text}</Text>
                    </div>
                    <Text as="time" dateTime={item.dateTime} className={styles.date}>{item.date}</Text>
                </Button>
            ))}
            {loading ? <Text as="p" className={styles.status} role="status">{loadingLabel}</Text> : null}
            {error ? <Text as="p" className={styles.status} role="alert">{error}</Text> : null}
            {!loading && !error && !items.length && emptyLabel ? (
                <Text as="p" className={styles.status} role="status">{emptyLabel}</Text>
            ) : null}
            {!loading && onLoadMore && loadMoreLabel ? (
                <Button className={styles.more} variant="secondary" fullWidth onClick={onLoadMore}>{loadMoreLabel}</Button>
            ) : null}
        </section>
    );
}
