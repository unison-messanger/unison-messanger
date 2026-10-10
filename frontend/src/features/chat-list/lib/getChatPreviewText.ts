import type { ChatPreview } from '@/entities/chat';

export type ChatPreviewMessageKey =
    | 'messenger.previewPhoto'
    | 'messenger.previewVideo'
    | 'messenger.previewFile';

export function getChatPreviewText(
    chat: ChatPreview,
    t: (key: ChatPreviewMessageKey) => string,
): string {
    if (chat.lastMessage.trim()) {
        return chat.lastMessage;
    }

    switch (chat.lastMessageKind) {
        case 'image':
            return t('messenger.previewPhoto');
        case 'video':
            return t('messenger.previewVideo');
        case 'file':
            return t('messenger.previewFile');
        default:
            return '';
    }
}
