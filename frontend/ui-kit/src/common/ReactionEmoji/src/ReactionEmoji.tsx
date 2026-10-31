import { ClownReaction } from '../../ClownReaction/src';
import { CryReaction } from '../../CryReaction/src';
import { HeartReaction } from '../../HeartReaction/src';
import { LaughReaction } from '../../LaughReaction/src';
import { MonkeyReaction } from '../../MonkeyReaction/src';
import type { ReactionEmojiId, ReactionEmojiProps } from '../../lib/reactions/types';
import { type FC } from 'react';

export interface ReactionEmojiComponentProps extends ReactionEmojiProps {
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
