import { useState, useTransition } from 'react';
import { useNavigate } from 'react-router';
import { createDirectChat, notifyChatsChanged } from '@/entities/chat';
import { isApiError } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';

export function useOpenDirectChat() {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const [openingUserId, setOpeningUserId] = useState<string | null>(null);
    const [openError, setOpenError] = useState<string | null>(null);
    const [, startTransition] = useTransition();

    const openChatWithUser = async (userId: string) => {
        if (openingUserId) {
            return;
        }

        setOpeningUserId(userId);
        setOpenError(null);

        try {
            const chat = await createDirectChat(userId);
            notifyChatsChanged();
            startTransition(() => {
                navigate(`/chats/${chat.id}`);
            });
        } catch (error) {
            setOpenError(
                isApiError(error)
                    ? error.message
                    : t('messenger.friendsStartChatError'),
            );
        } finally {
            setOpeningUserId(null);
        }
    };

    return { openingUserId, openError, openChatWithUser };
}
