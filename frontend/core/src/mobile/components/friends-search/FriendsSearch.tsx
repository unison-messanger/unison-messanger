import { useState, type FC } from 'react';
import { useNavigate } from 'react-router';
import { useMessengerChats } from '@/features/chat-list';
import { useContacts, useFriendsSearch, useOpenDirectChat } from '@/features/friends-search';
import { useTranslation } from '@/shared/i18n';
import { Button, Text, MobileFriendsSearchView, type MobileFriendsSearchViewProps } from '@unison-messanger/ui-kit';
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
        hasAnyResults: hasSearchResults,
    } = useFriendsSearch(query, chats);
    const { openingUserId, openError, openChatWithUser } = useOpenDirectChat();
    const { visibleContacts, savedIds, hasMore, loading, pending, error: contactsError, setSaved, loadMore } = useContacts(query);
    const error = openError ?? searchError ?? contactsError;
    const hasAnyResults = hasSearchResults || visibleContacts.length > 0;
    const showEmpty = isQueryActive && !isSearching && !error && !hasAnyResults;
    const knownChats = localChats.filter((chat) => !chat.peerUserId || !savedIds.has(chat.peerUserId));
    const usersToSave = globalUsers.filter((user) => !savedIds.has(user.id));
    const contactAction = (userId: string, save: boolean) => ({
        label: t(save ? 'messenger.contactsAdd' : 'messenger.contactsRemove'),
        disabled: pending || loading,
        onSelect: () => { void setSaved(userId, save); },
    });

    const sections: MobileFriendsSearchViewProps['sections'] = [];

    if (visibleContacts.length > 0 || hasMore) {
        const items = visibleContacts.map((contact) => ({
            id: contact.id,
            content: (
                <FriendsSearchResultItem
                    name={contact.displayName || contact.username || contact.id}
                    username={contact.username}
                    avatarUrl={contact.avatar}
                    actionLabel={t('messenger.friendsStartChat')}
                    disabled={openingUserId !== null}
                    isOpening={openingUserId === contact.id}
                    onSelect={() => { void openChatWithUser(contact.id); }}
                    contactAction={contactAction(contact.id, false)}
                />
            ),
        }));
        if (hasMore) {
            items.push({
                id: 'more-contacts',
                content: (
                    <Button type="button" variant="secondary" disabled={loading || pending} onClick={() => { void loadMore(); }}>
                        <Text>{t('messenger.contactsMore')}</Text>
                    </Button>
                ),
            });
        }
        sections.push({ id: 'contacts', title: t('messenger.contacts'), items });
    }

    if (knownChats.length > 0) {
        sections.push({
            id: 'chats',
            title: t('messenger.chats'),
            items: knownChats.map((chat) => ({
                id: chat.id,
                content: (
                    <FriendsSearchResultItem
                        name={chat.title}
                        username={chat.peerUsername}
                        avatarUrl={chat.avatarUrl}
                        actionLabel={t('messenger.friendsOpenChat')}
                        disabled={openingUserId !== null}
                        onSelect={() => navigate(`/chats/${chat.id}`)}
                        contactAction={chat.peerUserId ? contactAction(chat.peerUserId, true) : undefined}
                    />
                ),
            })),
        });
    }

    if (usersToSave.length > 0) {
        sections.push({
            id: 'users',
            title: t('messenger.friendsSearchGlobal'),
            items: usersToSave.map((user) => ({
                id: user.id,
                content: (
                    <FriendsSearchResultItem
                        name={user.displayName || user.username || user.id}
                        username={user.username}
                        avatarUrl={user.avatar}
                        actionLabel={t('messenger.friendsStartChat')}
                        disabled={openingUserId !== null}
                        isOpening={openingUserId === user.id}
                        onSelect={() => { void openChatWithUser(user.id); }}
                        contactAction={contactAction(user.id, true)}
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
            : !query.trim() && savedIds.size === 0 && !error
              ? t(loading ? 'messenger.contactsLoading' : 'messenger.contactsEmpty')
              : null;

    return (
        <MobileFriendsSearchView
            title={t('messenger.contacts')}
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
