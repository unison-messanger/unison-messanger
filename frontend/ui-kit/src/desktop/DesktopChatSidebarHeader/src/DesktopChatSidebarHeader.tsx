import { type FC } from 'react';
import { Avatar } from '../../../common/Avatar/src';
import { Bookmark } from '../../../common/Bookmark/src';
import { Button } from '../../../common/Button/src';
import { Dropdown } from '../../../common/Dropdown/src';
import { DropdownItem } from '../../../common/DropdownItem/src';
import { Input } from '../../../common/Input/src';
import { Menu } from '../../../common/Menu/src';
import { Search } from '../../../common/Search/src';

import { Text } from '../../../common/Text/src';
import styles from './DesktopChatSidebarHeader.module.css';

export interface DesktopChatSidebarHeaderProps {
    displayName: string;
    avatarSrc?: string;
    onOpenProfile: () => void;
    menuLabel: string;
    favoriteMessagesLabel?: string;
    onOpenFavorites?: () => void;
    contactsLabel?: string;
    onOpenContacts?: () => void;
    settingsLabel?: string;
    onOpenSettings?: () => void;
    createGroupLabel?: string;
    onCreateGroup?: () => void;
    searchPlaceholder: string;
    searchQuery: string;
    onSearchQueryChange: (value: string) => void;
}

export const DesktopChatSidebarHeader: FC<DesktopChatSidebarHeaderProps> = ({
    displayName,
    avatarSrc,
    menuLabel,
    favoriteMessagesLabel,
    onOpenFavorites,
    contactsLabel,
    onOpenContacts,
    settingsLabel,
    onOpenSettings,
    onOpenProfile,
    createGroupLabel,
    onCreateGroup,
    searchPlaceholder,
    searchQuery,
    onSearchQueryChange,
}) => {
    return (
        <header className={styles.sidebarHeader}>
            <Dropdown
                trigger={
                    <Button
                        type="button"
                        variant="ghost"
                        className={styles.menuButton}
                        aria-label={menuLabel}
                    >
                        <Menu />
                    </Button>
                }
            >
                <DropdownItem
                    className={styles.menuDropdownItem}
                    onClick={onOpenProfile}
                >
                    <span className={styles.menuDropdownIcon}>
                        <Avatar src={avatarSrc} alt={displayName} size={24} />
                    </span>
                    <Text rows={1} className={styles.menuDropdownLabel}>{displayName}</Text>
                </DropdownItem>
                <div className={styles.menuDropdownDivider} role="separator" />
                {favoriteMessagesLabel && onOpenFavorites ? (
                    <DropdownItem className={styles.menuDropdownItem} onClick={onOpenFavorites}>
                        <span className={styles.menuDropdownIcon}>
                            <Bookmark />
                        </span>
                        <Text rows={1} className={styles.menuDropdownLabel}>{favoriteMessagesLabel}</Text>
                    </DropdownItem>
                ) : null}
                {contactsLabel && onOpenContacts ? (
                    <DropdownItem className={styles.menuDropdownItem} onClick={onOpenContacts}>
                        <Text rows={1} className={styles.menuDropdownLabel}>{contactsLabel}</Text>
                    </DropdownItem>
                ) : null}
                {createGroupLabel && onCreateGroup ? (
                    <DropdownItem className={styles.menuDropdownItem} onClick={onCreateGroup}>
                        <Text rows={1} className={styles.menuDropdownLabel}>{createGroupLabel}</Text>
                    </DropdownItem>
                ) : null}
                {settingsLabel && onOpenSettings ? (
                    <DropdownItem className={styles.menuDropdownItem} onClick={onOpenSettings}>
                        <Text rows={1} className={styles.menuDropdownLabel}>{settingsLabel}</Text>
                    </DropdownItem>
                ) : null}
            </Dropdown>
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
