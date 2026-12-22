import { ContactActionIcon } from '../../../common/ContactActionIcon/src';
import { type FC } from 'react';
import { Avatar } from '../../../common/Avatar/src';
import { Button } from '../../../common/Button/src';
import { Text } from '../../../common/Text/src';
import { Input } from '../../../common/Input/src';
import { Search } from '../../../common/Search/src';
import styles from './MobileChatSidebarHeader.module.css';

export interface MobileChatSidebarHeaderProps {
    composeLabel?: string;
    onCompose?: () => void;
    profile?: { name: string; avatarSrc?: string; label: string; onOpen: () => void };
    createGroupLabel?: string;
    onCreateGroup?: () => void;
    searchPlaceholder: string;
    searchQuery: string;
    onSearchQueryChange: (value: string) => void;
}

export const MobileChatSidebarHeader: FC<MobileChatSidebarHeaderProps> = ({
    composeLabel,
    onCompose,
    profile,
    createGroupLabel,
    onCreateGroup,
    searchPlaceholder,
    searchQuery,
    onSearchQueryChange,
}) => {
    return (
        <header className={styles.sidebarHeader}>
            {profile ? <Button variant="icon" className={styles.menuButton} aria-label={profile.label} onClick={profile.onOpen}>
                <Avatar name={profile.name} src={profile.avatarSrc} size={36} />
            </Button> : null}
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
            {composeLabel && onCompose ? <Button variant="icon" aria-label={composeLabel} onClick={onCompose}><ContactActionIcon kind="compose" /></Button> : null}
            {createGroupLabel && onCreateGroup ? (
                <Button variant="secondary" onClick={onCreateGroup}><Text>{createGroupLabel}</Text></Button>
            ) : null}
        </header>
    );
};
