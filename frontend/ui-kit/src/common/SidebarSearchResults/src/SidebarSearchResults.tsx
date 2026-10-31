import { Text } from '../../Text/src';
import type { FC, ReactNode } from 'react';
import styles from './SidebarSearchResults.module.css';

export interface SidebarSearchStatus {
    id: string;
    message: ReactNode;
    alert?: boolean;
}

export interface SidebarSearchSection {
    id: string;
    title: string;
    items: { id: string; content: ReactNode }[];
}

export interface SidebarSearchResultsProps {
    statuses?: SidebarSearchStatus[];
    sections?: SidebarSearchSection[];
}

export const SidebarSearchResults: FC<SidebarSearchResultsProps> = ({ statuses = [], sections = [] }) => (
    <div className={styles.searchResults}>
        {statuses.map(({ id, message, alert }) => (
            <Text as="p" key={id} className={styles.searchStatus} role={alert ? 'alert' : undefined}>{message}</Text>
        ))}
        {sections.map(({ id, title, items }) => (
            <section key={id} className={styles.searchSection} aria-label={title}>
                <Text as="h2" className={styles.searchSectionTitle}>{title}</Text>
                <ul className={styles.searchList} role="list">
                    {items.map((item) => <li key={item.id}>{item.content}</li>)}
                </ul>
            </section>
        ))}
    </div>
);
