import { ClownReaction } from './ClownReaction';
import { CryReaction } from './CryReaction';
import { HeartReaction } from './HeartReaction';
import { LaughReaction } from './LaughReaction';
import { MonkeyReaction } from './MonkeyReaction';
import type { ReactionEmojiId, ReactionEmojiProps } from './types';

interface ReactionEmojiComponentProps extends ReactionEmojiProps {
    id: ReactionEmojiId;
}

export function ReactionEmoji({ id, ...props }: ReactionEmojiComponentProps) {
    switch (id) {
        case 'heart':
            return <HeartReaction {...props} />;
        case 'clown':
            return <ClownReaction {...props} />;
        case 'monkey':
            return <MonkeyReaction {...props} />;
        case 'laugh':
            return <LaughReaction {...props} />;
        case 'cry':
            return <CryReaction {...props} />;
    }
}
