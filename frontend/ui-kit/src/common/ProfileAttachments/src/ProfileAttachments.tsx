import { useId, useState, type ReactNode } from 'react';
import { Text } from '../../Text/src';
import styles from './ProfileAttachments.module.css';

export interface ProfileAttachmentItem { id: string; content: ReactNode }
export interface ProfileAttachmentsProps {
    media: ProfileAttachmentItem[];
    files: ProfileAttachmentItem[];
    mediaLabel: string;
    filesLabel: string;
    emptyLabel: string;
    loadingLabel: string;
    errorLabel: string;
    moreLabel: string;
    loading?: boolean;
    error?: boolean;
    hasMore?: boolean;
    onLoadMore: () => void;
}

export function ProfileAttachments({ media, files, mediaLabel, filesLabel, emptyLabel, loadingLabel, errorLabel, moreLabel, loading, error, hasMore, onLoadMore }: ProfileAttachmentsProps) {
    const [tab, setTab] = useState<'media' | 'files'>('media');
    const [limit, setLimit] = useState(24);
    const id = useId();
    const items = tab === 'media' ? media : files;
    return <section className={styles.root}>
        <div className={styles.tabs} role="tablist" aria-label={`${mediaLabel}, ${filesLabel}`}>
            {(['media', 'files'] as const).map(value => <button key={value} type="button" role="tab" id={`${id}-${value}`}
                aria-selected={tab === value} aria-controls={`${id}-panel`} tabIndex={tab === value ? 0 : -1}
                onClick={() => { setTab(value); setLimit(24); }}
                onKeyDown={event => {
                    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
                    event.preventDefault();
                    const next = event.key === 'Home' ? 'media' : event.key === 'End' ? 'files' : value === 'media' ? 'files' : 'media';
                    setTab(next); setLimit(24);
                    document.getElementById(`${id}-${next}`)?.focus();
                }}><Text>{value === 'media' ? mediaLabel : filesLabel}</Text></button>)}
        </div>
        <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-${tab}`} tabIndex={0} aria-busy={loading}>
            {items.length ? <div className={tab === 'media' ? styles.grid : styles.files}>
                {items.slice(0, limit).map(item => <div key={item.id} className={styles.item}>{item.content}</div>)}
            </div> : !loading && !error ? <Text as="p" className={styles.status}>{emptyLabel}</Text> : null}
            {loading ? <Text as="p" role="status" className={styles.status}>{loadingLabel}</Text> : null}
            {error ? <Text as="p" role="alert" className={styles.status}>{errorLabel}</Text> : null}
            {items.length > limit || hasMore || error ? <button type="button" className={styles.more} disabled={loading}
                onClick={() => { if (items.length > limit) setLimit(limit + 24); else onLoadMore(); }}><Text>{moreLabel}</Text></button> : null}
        </div>
    </section>;
}
