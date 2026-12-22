import { useEffect, useMemo, useRef, useState } from 'react';
import type { UserProfile } from '@/entities/user';
import { listAllContacts, removeContact, saveContact } from '@/entities/user/api/contacts';
import { useTranslation } from '@/shared/i18n';
import { normalizeFriendsSearchQuery } from './friendsSearch';

export function useContacts(query: string) {
    const { t } = useTranslation();
    const [contacts, setContacts] = useState<UserProfile[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const [pending, setPending] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const locked = useRef(false);

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        setError(false);
        void listAllContacts(controller.signal).then(items => {
            if (!controller.signal.aborted) setContacts(items);
        }).catch(() => {
            if (!controller.signal.aborted) setError(true);
        }).finally(() => {
            if (!controller.signal.aborted) setLoading(false);
        });
        return () => controller.abort();
    }, [attempt]);

    async function setSaved(userId: string, save: boolean) {
        if (locked.current || loading) return false;
        locked.current = true;
        setPending(true);
        setError(false);
        try {
            if (save) {
                const contact = await saveContact(userId);
                setContacts(current => current.some(({ id }) => id === contact.id) ? current : [...current, contact]);
            } else {
                await removeContact(userId);
                setContacts(current => current.filter(({ id }) => id !== userId));
            }
            return true;
        } catch { setError(true); return false; }
        finally { locked.current = false; setPending(false); }
    }

    const savedIds = useMemo(() => new Set(contacts.map(({ id }) => id)), [contacts]);
    const visibleContacts = useMemo(() => {
        const filter = normalizeFriendsSearchQuery(query);
        return contacts.filter(contact => !filter || [contact.id, contact.displayName, contact.username]
            .some(value => (value ?? '').toLocaleLowerCase().includes(filter)));
    }, [contacts, query]);
    const refresh = () => setAttempt(value => value + 1);
    return { contacts, visibleContacts, savedIds, loading, pending,
        error: error ? t('messenger.contactsError') : null, setSaved, refresh,
        hasMore: false, loadMore: refresh,
    };
}
