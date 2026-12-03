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
    contactAction?: {
        label: string;
        disabled?: boolean;
        onSelect: () => void;
    };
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
    contactAction,
}) => {
    const item = (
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

    return contactAction ? (
        <div className={styles.itemGroup}>
            {item}
            <button
                type="button"
                className={styles.contactAction}
                disabled={contactAction.disabled}
                onClick={contactAction.onSelect}
            >
                <Text>{contactAction.label}</Text>
            </button>
        </div>
    ) : item;
}
