import type { Message } from '@/entities/message/model/types';
import { useUserPreviews, type UserPreview } from '@/entities/user';
import { useTranslation } from '@/shared/i18n';
import { MobileMessageComposer, type MobileComposerAttachment, type MobileComposerAttachMode, type MobileMessageComposerHandle } from '@unison-messanger/ui-kit';
import { forwardRef, useMemo } from 'react';

export type ComposerAttachMode = MobileComposerAttachMode;
export type ComposerAttachment = MobileComposerAttachment;
export type MessageComposerHandle = MobileMessageComposerHandle;

interface MessageComposerProps {
    disabled?: boolean;
    onSend: (text: string, attachments: ComposerAttachment[]) => Promise<void>;
    onTypingChange?: (isTyping: boolean) => void;
    replyTo?: Message;
    onReplyClear?: () => void;
    userPreviewSeed?: UserPreview[];
}

export const MessageComposer = forwardRef<MessageComposerHandle, MessageComposerProps>(function MessageComposer({ replyTo, userPreviewSeed = [], ...props }, ref) {
    const { t } = useTranslation();
    const replyUserIds = useMemo(() => replyTo ? [replyTo.senderId] : [], [replyTo]);
    const userPreviews = useUserPreviews(replyUserIds, userPreviewSeed);
    const authorName = replyTo ? userPreviews[replyTo.senderId]?.name || replyTo.senderId : null;
    return <MobileMessageComposer
        {...props}
        ref={ref}
        replyTo={replyTo ? { authorLabel: `${t('messenger.replyTo')} ${authorName}`, content: replyTo.content || t('messenger.attachFile') } : undefined}
        labels={{
            attachFile: t('messenger.attachFile'),
            attachPhotoOrVideo: t('messenger.attachPhotoOrVideo'),
            removeAttachment: t('messenger.removeAttachment'),
            replyTo: t('messenger.cancelReply'),
            messagePlaceholder: t('messenger.messagePlaceholder'),
            send: t('messenger.send'),
        }}
    />;
});
