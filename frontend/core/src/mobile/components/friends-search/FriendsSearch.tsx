import { useState, type FC } from 'react';
import { useNavigate } from 'react-router';
import { getCurrentAvatarUrl } from '@/entities/user';
import { useMessengerChats } from '@/features/chat-list';
import { useFriendsSearch, useOpenDirectChat } from '@/features/friends-search';
import { useTranslation } from '@/shared/i18n';
import { MobileFriendsSearchView, type MobileFriendsSearchViewProps } from './FriendsSearchView';
import { FriendsSearchResultItem } from './FriendsSearchResultItem';

export const FriendsSearch: FC = () => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const [query, setQuery] = useState('');
    const chats = useMessengerChats();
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

    const sections: MobileFriendsSearchViewProps['sections'] = [];

    if (localChats.length > 0) {
        sections.push({
            id: 'chats',
            title: t('messenger.chats'),
            items: localChats.map((chat) => ({
                id: chat.id,
                content: (
                    <FriendsSearchResultItem
                        name={chat.title}
                        username={chat.peerUsername}
                        avatarUrl={chat.avatarUrl}
                        actionLabel={t('messenger.friendsOpenChat')}
                        disabled={openingUserId !== null}
                        onSelect={() => navigate(`/chats/${chat.id}`)}
                    />
                ),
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

    const status = isQueryTooShort
        ? t('messenger.friendsSearchMinLength')
        : isSearching && !hasAnyResults
          ? t('messenger.friendsSearchLoading')
          : showEmpty
            ? t('common.nothingFound')
            : null;

    return (
        <MobileFriendsSearchView
            title={t('messenger.friendsSearchTitle')}
            hint={t('messenger.friendsSearchHint')}
            placeholder={t('messenger.friendsSearchPlaceholder')}
            query={query}
            onQueryChange={setQuery}
            error={error}
            status={status}
            sections={sections}
            backLabel={t('messenger.backToChats')}
            onBack={() => navigate('/')}
        />
    );
};
