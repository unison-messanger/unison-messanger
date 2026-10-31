import { type FC } from 'react';
import { Input } from '../../../common/Input/src';
import { Search } from '../../../common/Search/src';
import styles from './MobileChatSidebarHeader.module.css';

export interface MobileChatSidebarHeaderProps {
    searchPlaceholder: string;
    searchQuery: string;
    onSearchQueryChange: (value: string) => void;
}

export const MobileChatSidebarHeader: FC<MobileChatSidebarHeaderProps> = ({
    searchPlaceholder,
    searchQuery,
    onSearchQueryChange,
}) => {
    return (
        <header className={styles.sidebarHeader}>
            <div className={styles.searchInput}>
                <span className={styles.searchIcon}>
                    <Search width={18} height={18} />
                </span>
                <Input
                    type="search"
                    name="chat-search"
                    id="chat-search"
                    value={searchQuery}
                    onChange={onSearchQueryChange}
                    placeholder={searchPlaceholder}
                    aria-label={searchPlaceholder}
                />
            </div>
        </header>
    );
};
