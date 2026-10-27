import { ClownReaction } from './ClownReaction';
import { CryReaction } from './CryReaction';
import { HeartReaction } from './HeartReaction';
import { LaughReaction } from './LaughReaction';
import { MonkeyReaction } from './MonkeyReaction';
import type { ReactionEmojiId, ReactionEmojiProps } from './types';
import { type FC } from 'react';

interface ReactionEmojiComponentProps extends ReactionEmojiProps {
    id: ReactionEmojiId;
}

export const ReactionEmoji: FC<ReactionEmojiComponentProps> = ({ id, ...props }) => {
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
