'use client';

import type { UserProfile } from '@/entities/user';
import { useTranslation } from '@/shared/i18n';
import { Avatar } from '@/shared/ui';
import styles from './FriendsSearch.module.css';

interface FriendsSearchResultItemProps {
    user: UserProfile;
    disabled: boolean;
    isOpening: boolean;
    onSelect: () => void;
}

export function FriendsSearchResultItem({
    user,
    disabled,
    isOpening,
    onSelect,
}: FriendsSearchResultItemProps) {
    const { t } = useTranslation();
    const displayName = user.displayName || user.username;

    return (
        <button
            type="button"
            className={styles.item}
            disabled={disabled}
            onClick={onSelect}
        >
            <Avatar src={user.avatar} name={displayName} size={44} />
            <div className={styles.body}>
                <span className={styles.displayName}>{displayName}</span>
                {user.username ? (
                    <span className={styles.username}>@{user.username}</span>
                ) : null}
            </div>
            <span className={styles.action}>
                {isOpening
                    ? t('messenger.friendsStartingChat')
                    : t('messenger.friendsStartChat')}
            </span>
        </button>
    );
}
