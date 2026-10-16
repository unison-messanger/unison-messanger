import { useTranslation } from '@/shared/i18n';
import { Avatar } from '@/shared/ui';
import styles from './FriendsSearch.module.css';
import { type FC } from 'react';

interface FriendsSearchResultItemProps {
    name: string;
    username?: string | null;
    avatarUrl?: string | null;
    actionLabel: string;
    disabled?: boolean;
    isOpening?: boolean;
    onSelect: () => void;
}

export const FriendsSearchResultItem: FC<FriendsSearchResultItemProps> = ({
    name,
    username,
    avatarUrl,
    actionLabel,
    disabled = false,
    isOpening = false,
    onSelect,
}) => {
    const { t } = useTranslation();

    return (
        <button
            type="button"
            className={styles.item}
            disabled={disabled}
            onClick={onSelect}
        >
            <Avatar src={avatarUrl} name={name} size={44} />
            <div className={styles.body}>
                <span className={styles.displayName}>{name}</span>
                {username ? <span className={styles.username}>@{username}</span> : null}
            </div>
            <span className={styles.action}>
                {isOpening ? t('messenger.friendsStartingChat') : actionLabel}
            </span>
        </button>
    );
}
