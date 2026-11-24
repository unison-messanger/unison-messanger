import type { Chat } from '@/entities/chat';
import { getCurrentAvatarUrl } from '@/entities/user';
import { ChatListItem } from '../../components/chat-list';
import { FriendsSearchResultItem } from '../../components/friends-search/FriendsSearchResultItem';
import { useFriendsSearch, useOpenDirectChat } from '@/features/friends-search';
import { useTranslation } from '@/shared/i18n';
import {
    SidebarSearchResults,
    type SidebarSearchSection,
    type SidebarSearchStatus,
} from '@unison-messanger/ui-kit';
import { type FC } from 'react';

interface ChatSidebarSearchResultsProps {
    query: string;
    chats: Chat[];
    activeChatId: string | null;
}

export const ChatSidebarSearchResults: FC<ChatSidebarSearchResultsProps> = ({
    query,
    chats,
    activeChatId,
}) => {
    const { t } = useTranslation();
    const {
        localChats,
        globalUsers,
        isSearching,
        error: searchError,
        isQueryTooShort,
        isQueryActive,
        hasAnyResults,
    } = useFriendsSearch(query, chats);
    const { openingUserId, openError, openChatWithUser } = useOpenDirectChat();
    const error = openError ?? searchError;
    const showEmpty = isQueryActive && !isSearching && !error && !hasAnyResults;

    const statuses: SidebarSearchStatus[] = [];
    if (error) statuses.push({ id: 'error', message: error, alert: true });
    if (isQueryTooShort) statuses.push({ id: 'short', message: t('messenger.friendsSearchMinLength') });
    if (isSearching && !hasAnyResults) statuses.push({ id: 'loading', message: t('messenger.friendsSearchLoading') });
    if (showEmpty) statuses.push({ id: 'empty', message: t('common.nothingFound') });

    const sections: SidebarSearchSection[] = [];
    if (localChats.length > 0) {
        sections.push({
            id: 'chats',
            title: t('messenger.chats'),
            items: localChats.map((chat) => ({
                id: chat.id,
                content: <ChatListItem chat={chat} isActive={chat.id === activeChatId} />,
            })),
        });
    }
    if (globalUsers.length > 0) {
        sections.push({
            id: 'users',
            title: t('messenger.friendsSearchGlobal'),
            items: globalUsers.map((user) => ({
                id: user.id,
                content: (
                    <FriendsSearchResultItem
                        name={user.displayName || user.username}
                        username={user.username}
                        avatarUrl={getCurrentAvatarUrl(user)}
                        actionLabel={t('messenger.friendsStartChat')}
                        disabled={openingUserId !== null}
                        isOpening={openingUserId === user.id}
                        onSelect={() => { void openChatWithUser(user.id); }}
                    />
                ),
            })),
        });
    }
    return <SidebarSearchResults statuses={statuses} sections={sections} />;
};
