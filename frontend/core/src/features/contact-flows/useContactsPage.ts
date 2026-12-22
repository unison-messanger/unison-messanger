import { useState } from 'react';
import { useAppSelector } from '@/app/store';
import { useLocation, useNavigate } from 'react-router';
import { selectUserProfile } from '@/entities/user';
import { useContacts, useFriendsSearch, useOpenDirectChat } from '@/features/friends-search';
import type { ContactsViewProps } from '@unison-messanger/ui-kit';
import { useContactFlowLabels } from './labels';
import { groupContacts } from './contactData';

export function useContactsPage() {
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const profile = useAppSelector(selectUserProfile);
    const { labels, label, locale } = useContactFlowLabels();
    const adding = pathname === '/friends/search';
    const [query, setQuery] = useState('');
    const [selectedId, setSelectedId] = useState<string>();
    const [groupOpened, setGroupOpened] = useState(false);
    const contacts = useContacts(adding ? '' : query);
    const search = useFriendsSearch(adding ? query : '', []);
    const direct = useOpenDirectChat();
    const users = search.globalUsers.filter(user => !contacts.savedIds.has(user.id));
    const pending = contacts.pending || Boolean(direct.openingUserId);
    const loading = contacts.loading || adding && search.isSearching;
    const error = contacts.error ?? direct.openError ?? (adding ? search.error : null);
    const groups = groupContacts(adding ? users : contacts.visibleContacts, locale);
    const changeQuery = (value: string) => { setQuery(value); setSelectedId(undefined); };
    const back = () => { if (pending) return; if (adding) { changeQuery(''); void navigate('/contacts'); } else void navigate('/'); };
    async function save() {
        if (!selectedId || pending || !users.some(user => user.id === selectedId)) return;
        if (await contacts.setSaved(selectedId, true)) { changeQuery(''); void navigate('/contacts'); }
    }
    let status: string | undefined;
    if (loading) status = labels.loading;
    else if (!error && adding && !search.isQueryActive) status = label('searchHint');
    else if (!error && !groups.length) status = label(query.trim() ? 'searchEmpty' : 'empty');
    else if (adding && selectedId) status = label('selectContact');
    const view: ContactsViewProps = {
        mode: adding ? 'newContact' : 'contacts', labels, query, groups, selectedId: users.some(user => user.id === selectedId) ? selectedId : undefined, pending, loading, error, status,
        onQueryChange: changeQuery, onBack: back,
        onNewContact: () => { changeQuery(''); void navigate('/friends/search'); },
        onCreateGroup: () => setGroupOpened(true),
        onSelect: id => { if (adding) setSelectedId(id); else void direct.openChatWithUser(id); },
        onRemove: id => { void contacts.setSaved(id, false); }, onSave: () => { void save(); },
        onRetry: () => { contacts.refresh(); search.retry(); },
    };
    return { view, viewerId: profile?.id, groupOpened, closeGroup: () => { setGroupOpened(false); contacts.refresh(); } };
}
