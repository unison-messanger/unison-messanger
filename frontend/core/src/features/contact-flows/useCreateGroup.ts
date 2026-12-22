import { useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { createGroupChat, notifyChatsChanged } from '@/entities/chat';
import { listAllContacts } from '@/entities/user/api/contacts';
import { useContacts } from '@/features/friends-search';
import type { GroupCreateViewProps } from '@unison-messanger/ui-kit';
import { useContactFlowLabels } from './labels';
import { groupContacts, toContactItem } from './contactData';
import { createGroupFromContacts, GroupSelectionError, MAX_GROUP_MEMBERS } from './groupSelection';

export function useCreateGroup(viewerId: string, onClose: () => void): GroupCreateViewProps {
    const navigate = useNavigate();
    const { labels, label, locale } = useContactFlowLabels();
    const [query, setQuery] = useState('');
    const contacts = useContacts(query);
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [step, setStep] = useState<'members' | 'details'>('members');
    const [name, setName] = useState('');
    const [pending, setPending] = useState(false);
    const [error, setError] = useState<string>();
    const locked = useRef(false);
    const selected = contacts.contacts.filter(contact => selectedIds.includes(contact.id) && contact.id !== viewerId).map(toContactItem);
    const groups = groupContacts(contacts.visibleContacts.filter(contact => contact.id !== viewerId), locale);
    function toggle(id: string) {
        if (locked.current || id === viewerId) return;
        setSelectedIds(current => current.includes(id) ? current.filter(value => value !== id)
            : contacts.savedIds.has(id) && current.length < MAX_GROUP_MEMBERS ? [...current, id] : current);
    }
    const canContinue = selected.length > 0 && (step === 'members' || Boolean(name.trim()) && Array.from(name.trim()).length <= 100);
    async function proceed() {
        if (locked.current || contacts.loading || !canContinue) return;
        if (step === 'members') { setStep('details'); return; }
        locked.current = true;
        setPending(true);
        setError(undefined);
        try {
            const roomId = await createGroupFromContacts(name, selected.map(contact => contact.id), viewerId, {
                loadContacts: listAllContacts, createGroup: createGroupChat,
            });
            notifyChatsChanged();
            onClose();
            void navigate(`/chats/${encodeURIComponent(roomId)}`);
        } catch (reason) {
            const stale = reason instanceof GroupSelectionError && reason.reason === 'contactsChanged'
                || reason instanceof Error && reason.message.includes('group_members_must_be_contacts');
            setError(label(stale ? 'contactsChanged' : 'createFailed'));
            if (stale) { setStep('members'); setSelectedIds([]); contacts.refresh(); }
        } finally { locked.current = false; setPending(false); }
    }
    return { labels, step, name, query, groups, selected, count: `${selected.length}/${MAX_GROUP_MEMBERS}`,
        memberLimit: MAX_GROUP_MEMBERS, canContinue, pending, loading: contacts.loading,
        error: error ?? contacts.error, status: contacts.loading ? labels.loading : !groups.length ? label(query.trim() ? 'searchEmpty' : 'empty') : undefined,
        onQueryChange: setQuery, onNameChange: setName, onToggle: toggle,
        onBack: () => { if (!locked.current) { if (step === 'details') setStep('members'); else onClose(); } },
        onClose: () => { if (!locked.current) onClose(); }, onContinue: () => { void proceed(); },
        onRetry: () => { setError(undefined); contacts.refresh(); },
        onFindContacts: () => { onClose(); void navigate('/friends/search'); },
    };
}
