import type { TranslationKey } from '@/shared/i18n';
import type { ReactionEmojiId } from '@unison-messanger/ui-kit';

export const reactionLabelKeys = {
    heart: 'messenger.reactionHeart',
    clown: 'messenger.reactionClown',
    monkey: 'messenger.reactionMonkey',
    laugh: 'messenger.reactionLaugh',
    cry: 'messenger.reactionCry',
} as const satisfies Record<ReactionEmojiId, TranslationKey>;
