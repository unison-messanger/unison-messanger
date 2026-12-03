import { useId, useState, type FC } from 'react';
import type { UserProfile } from '@/entities/user';
import { useTranslation } from '@/shared/i18n';
import { Field, FriendsSearchResultItem, Text } from '@unison-messanger/ui-kit';
import { useChatUserSearch } from './useChatUserSearch';

interface ChatUserFinderProps {
    exclude: string[];
    disabled?: boolean;
    onAdd: (user: UserProfile) => void;
}

export const ChatUserFinder: FC<ChatUserFinderProps> = ({ exclude, disabled, onAdd }) => {
    const { t } = useTranslation();
    const id = useId();
    const [query, setQuery] = useState('');
    const { ready, result } = useChatUserSearch(query);
    const options = result?.items.filter((user) => !exclude.includes(user.id)) ?? [];

    return <>
        <Field id={id} name="member-search" type="search" label={t('messenger.friendsSearchPlaceholder')}
            value={query} onChange={setQuery} autoComplete="off" />
        {ready && !result ? <Text role="status">{t('messenger.friendsSearchLoading')}</Text> : null}
        {result?.failed ? <Text role="alert">{t('messenger.friendsSearchError')}</Text> : null}
        {result && !result.failed && options.length === 0 ? <Text role="status">{t('common.nothingFound')}</Text> : null}
        {options.map((user) => (
            <FriendsSearchResultItem key={user.id} name={user.displayName || user.username || user.id}
                username={user.username} avatarUrl={user.avatar}
                actionLabel={t('messenger.addMember')} openingLabel={t('common.loading')}
                disabled={disabled} onSelect={() => onAdd(user)} />
        ))}
    </>;
};
