import type { Chat } from '@/entities/chat';
import type { TranslationKey } from '@/shared/i18n';

export function getDeleteForEveryoneLabel(
    chat: Chat,
    t: (key: TranslationKey) => string,
): string | undefined {
    if (chat.type !== 'direct') return t('messenger.deleteForAllParticipants');

    const name = chat.title.trim();
    return chat.peerUserId && name && name !== chat.peerUserId
        ? t('messenger.deleteForEveryoneWithName').replace('{name}', () => name)
        : t('messenger.deleteForEveryone');
}
