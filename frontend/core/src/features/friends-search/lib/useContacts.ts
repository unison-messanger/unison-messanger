import { useEffect, useMemo, useState } from 'react';
import type { UserProfile } from '@/entities/user';
import { apiRequest } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';
import { normalizeFriendsSearchQuery } from './friendsSearch';

interface ContactsPage {
    items: UserProfile[];
    nextCursor: string;
}

const contactListPath = '/users/me/contacts';

function listContacts(cursor = '', signal?: AbortSignal): Promise<ContactsPage> {
    const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
    return apiRequest<ContactsPage>(contactListPath + query, { signal });
}

export function useContacts(query: string) {
    const { t } = useTranslation();
    const [contacts, setContacts] = useState<UserProfile[]>([]);
    const [cursor, setCursor] = useState('');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const [pending, setPending] = useState(false);

    useEffect(() => {
        const controller = new AbortController();
        void listContacts('', controller.signal).then((page) => {
            if (controller.signal.aborted) return;
            setContacts(page.items);
            setCursor(page.nextCursor);
            setLoading(false);
        }).catch(() => {
            if (controller.signal.aborted) return;
            setError(true);
            setLoading(false);
        });
        return () => controller.abort();
    }, []);

    async function loadMore() {
        if (!cursor || loading || pending) return;
        setLoading(true);
        setError(false);
        try {
            const page = await listContacts(cursor);
            setContacts((current) => {
                const ids = new Set(current.map(({ id }) => id));
                return [...current, ...page.items.filter(({ id }) => !ids.has(id))];
            });
            setCursor(page.nextCursor);
        } catch {
            setError(true);
        } finally {
            setLoading(false);
        }
    }

    async function setSaved(userId: string, save: boolean) {
        if (pending || loading) return;
        setPending(true);
        setError(false);
        try {
            const path = `${contactListPath}/${encodeURIComponent(userId)}`;
            if (save) {
                const { contact } = await apiRequest<{ contact: UserProfile }>(path, { method: 'PUT' });
                setContacts((current) =>
                    current.some(({ id }) => id === contact.id) ? current : [...current, contact],
                );
            } else {
                await apiRequest(path, { method: 'DELETE' });
                setContacts((current) => current.filter(({ id }) => id !== userId));
            }
        } catch {
            setError(true);
        } finally {
            setPending(false);
        }
    }

    const savedIds = useMemo(() => new Set(contacts.map(({ id }) => id)), [contacts]);
    const visibleContacts = useMemo(() => {
        const filter = normalizeFriendsSearchQuery(query);
        if (!filter) return contacts;
        return contacts.filter((contact) =>
            [contact.id, contact.displayName, contact.username].some((value) =>
                (value ?? '').toLowerCase().includes(filter),
            ),
        );
    }, [contacts, query]);

    return {
        visibleContacts,
        savedIds,
        hasMore: Boolean(cursor),
        loading,
        pending,
        error: error ? t('messenger.contactsError') : null,
        loadMore,
        setSaved,
    };
}
