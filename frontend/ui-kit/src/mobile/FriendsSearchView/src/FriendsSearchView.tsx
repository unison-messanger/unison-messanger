import { type FC, type ReactNode } from 'react';
import { Input } from '../../../common/Input/src';
import { Button } from '../../../common/Button/src';
import { Text } from '../../../common/Text/src';
import styles from './FriendsSearchView.module.css';

export interface MobileFriendsSearchViewProps {
    title: string;
    hint: string;
    placeholder: string;
    query: string;
    onQueryChange: (value: string) => void;
    error?: string | null;
    status?: string | null;
    sections: { id: string; title: string; items: { id: string; content: ReactNode }[] }[];
    backLabel: string;
    onBack: () => void;
}

export const MobileFriendsSearchView: FC<MobileFriendsSearchViewProps> = ({
    title, hint, placeholder, query, onQueryChange, error, status, sections,
    backLabel, onBack,
}) => (
    <div className={styles.root}>
        <div className={styles.header}>
            <Text as="h1" className={styles.title}>{title}</Text>
            <Text as="p" className={styles.hint}>{hint}</Text>
        </div>
        <Input
            className={styles.searchInput}
            type="search"
            value={query}
            autoFocus
            autoComplete="off"
            placeholder={placeholder}
            aria-label={placeholder}
            onChange={onQueryChange}
        />
        {error ? <Text as="p" className={styles.status} role="alert">{error}</Text> : null}
        {status ? <Text as="p" className={styles.status}>{status}</Text> : null}
        {sections.length > 0 ? (
            <div className={styles.results}>
                {sections.map((section) => (
                    <section key={section.id} className={styles.section} aria-label={section.title}>
                        <Text as="h2" className={styles.sectionTitle}>{section.title}</Text>
                        <ul className={styles.list} role="list">
                            {section.items.map((item) => <li key={item.id}>{item.content}</li>)}
                        </ul>
                    </section>
                ))}
            </div>
        ) : null}

            <div className={styles.footer}>
                <Button type="button" variant="secondary" onClick={onBack}>
                    <Text>{backLabel}</Text>
                </Button>
            </div>
    </div>
);
