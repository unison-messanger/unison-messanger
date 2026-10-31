import { Text } from '../../Text/src';
import { Avatar } from '../../Avatar/src';
import styles from './FriendsSearchResultItem.module.css';
import { type FC } from 'react';

export interface FriendsSearchResultItemProps {
    name: string;
    username?: string | null;
    avatarUrl?: string | null;
    actionLabel: string;
    openingLabel: string;
    disabled?: boolean;
    isOpening?: boolean;
    onSelect: () => void;
}

export const FriendsSearchResultItem: FC<FriendsSearchResultItemProps> = ({
    name,
    username,
    avatarUrl,
    actionLabel,
    openingLabel,
    disabled = false,
    isOpening = false,
    onSelect,
}) => {
    return (
        <button
            type="button"
            className={styles.item}
            disabled={disabled}
            onClick={onSelect}
        >
            <Avatar src={avatarUrl} name={name} size={44} />
            <div className={styles.body}>
                <Text rows={1} className={styles.displayName}>{name}</Text>
                {username ? <Text rows={1} className={styles.username}>@{username}</Text> : null}
            </div>
            <Text className={styles.action}>
                {isOpening ? openingLabel : actionLabel}
            </Text>
        </button>
    );
}
