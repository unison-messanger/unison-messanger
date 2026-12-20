import type { Message } from '@/entities/message/model/types';
import { useUserPreviews, type UserPreview } from '@/entities/user';
import { useTranslation } from '@/shared/i18n';
import { DesktopMessageComposer, type DesktopComposerAttachment, type DesktopComposerAttachMode, type DesktopMessageComposerHandle } from '@unison-messanger/ui-kit';
import { forwardRef, useMemo } from 'react';

export type ComposerAttachMode = DesktopComposerAttachMode;
export type ComposerAttachment = DesktopComposerAttachment;
export type MessageComposerHandle = DesktopMessageComposerHandle;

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
    return <DesktopMessageComposer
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
