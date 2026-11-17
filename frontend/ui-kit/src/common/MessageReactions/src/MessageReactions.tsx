import type { FC } from 'react';
import { Avatar } from '../../Avatar/src';
import { Text } from '../../Text/src';
import { ReactionEmoji, type ReactionEmojiId } from '../../ReactionEmoji/src';
import styles from './MessageReactions.module.css';

export interface MessageReactionAvatar {
    id: string;
    name: string;
    src?: string | null;
    fresh?: boolean;
}

export interface MessageReactionItem {
    id: ReactionEmojiId;
    label?: string;
    count: number;
    mine?: boolean;
    fresh?: boolean;
    animationKey?: string;
    avatars?: readonly MessageReactionAvatar[];
}

export interface MessageReactionsProps {
    items: readonly MessageReactionItem[];
    onToggle: (reaction: ReactionEmojiId) => void;
}

export const MessageReactions: FC<MessageReactionsProps> = ({ items, onToggle }) => {
    if (!items.length) return null;
    return (
        <div className={styles.reactionChips}>
            {items.map(item => (
                <button
                    key={`${item.id}-${item.animationKey ?? ''}`}
                    type="button"
                    aria-label={item.label ? `${item.label}, ${item.count}` : undefined}
                    aria-pressed={Boolean(item.mine)}
                    className={[styles.reactionChip, item.mine ? styles.reactionChipMine : '', item.fresh ? styles.reactionChipFresh : ''].filter(Boolean).join(' ')}
                    onClick={() => onToggle(item.id)}
                >
                    <ReactionEmoji id={item.id} size={26} animated={item.fresh} />
                    {item.avatars?.length ? (
                        <span className={styles.reactionChipAvatars}>
                            {item.avatars.map((avatar, index) => (
                                <span key={avatar.id} className={[styles.reactionChipAvatar, avatar.fresh ? styles.reactionChipAvatarFresh : ''].filter(Boolean).join(' ')} style={{ zIndex: index + 1 }}>
                                    <Avatar src={avatar.src} name={avatar.name} size={22} />
                                </span>
                            ))}
                        </span>
                    ) : <Text className={styles.reactionChipCount}>{item.count}</Text>}
                </button>
            ))}
        </div>
    );
};
