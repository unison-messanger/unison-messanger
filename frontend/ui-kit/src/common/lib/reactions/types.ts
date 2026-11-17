export const REACTION_EMOJI_IDS = [
    'heart',
    'clown',
    'monkey',
    'laugh',
    'cry',
] as const;

export type ReactionEmojiId = (typeof REACTION_EMOJI_IDS)[number];

export interface ReactionEmojiProps {
    size?: number;
    className?: string;
    animated?: boolean;
    /** Accessible name when the icon conveys information on its own. */
    label?: string;
}
