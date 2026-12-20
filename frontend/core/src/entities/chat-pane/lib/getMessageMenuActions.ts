import type { Chat } from '@/entities/chat';
import type { Message } from '@/entities/message';
import type { TranslationKey } from '@/shared/i18n';
import { getDeleteForEveryoneLabel } from './getDeleteForEveryoneLabel';

export function getMessageMenuActions(
    chat: Chat,
    viewerId: string | null,
    message: Pick<Message, 'chatId' | 'senderId' | 'kind' | 'decryptionUnavailable'>,
    t: (key: TranslationKey) => string,
) {
    if (!viewerId || message.chatId !== chat.id || !chat.memberIds.includes(viewerId)) {
        return { canEdit: false, deleteForEveryoneLabel: undefined };
    }

    const author = message.senderId === viewerId;
    // The creator is immutable. A membership role alone does not grant this permission.
    const canDeleteForEveryone = author || chat.type === 'direct' ||
        (chat.type === 'group' && chat.createdBy === viewerId);

    return {
        canEdit: author && message.kind === 'text' && !message.decryptionUnavailable,
        deleteForEveryoneLabel: canDeleteForEveryone ? getDeleteForEveryoneLabel(chat, t) : undefined,
    };
}
