import type { ReactionMenuPosition } from '@/entities/chat-pane/model/types';
import { useTranslation } from '@/shared/i18n';
import { DesktopReactionMenu, type ReactionEmojiId } from '@unison-messanger/ui-kit';
import type { FC, ReactNode } from 'react';
export type { ReactionMenuPosition };

interface ReactionMenuProps {
    position: ReactionMenuPosition;
    isMine: boolean;
    onSelect: (reaction: ReactionEmojiId) => void;
    onReply?: () => void;
    onCopy?: () => void;
    onEdit?: () => void;
    onDeleteForMe: () => void;
    deleteForEveryone?: { label: string; onSelect: () => void };
    onClose: () => void;
    children: ReactNode;
}

export const ReactionMenu: FC<ReactionMenuProps> = ({ onDeleteForMe, ...props }) => {
    const { t } = useTranslation();
    return <DesktopReactionMenu
        {...props}
        deleteForMe={{ label: t('messenger.deleteForMe'), onSelect: onDeleteForMe }}
        labels={{
            reactionMenu: t('messenger.reactionMenu'),
            messageMenu: t('messenger.messageMenu'),
            reply: t('messenger.reply'),
            copy: t('messenger.copy'),
            edit: t('messenger.editMessage'),
            delete: t('messenger.delete'),
            reactions: { heart: t('messenger.reactionHeart'), clown: t('messenger.reactionClown'), monkey: t('messenger.reactionMonkey'), laugh: t('messenger.reactionLaugh'), cry: t('messenger.reactionCry') },
        }}
    />;
};
