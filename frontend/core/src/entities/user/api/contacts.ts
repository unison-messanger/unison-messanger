import type { UserProfile } from '../model/types';
import { apiRequest } from '@/shared/api';

const path = '/users/me/contacts';

export async function listAllContacts(signal?: AbortSignal): Promise<UserProfile[]> {
    const contacts = new Map<string, UserProfile>();
    const visited = new Set<string>();
    let cursor = '';
    do {
        const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
        const page = await apiRequest<{ items: UserProfile[]; nextCursor?: string }>(path + query, { signal });
        for (const contact of page.items) contacts.set(contact.id, contact);
        cursor = page.nextCursor ?? '';
        if (cursor && visited.has(cursor)) throw new Error('Repeated contact cursor');
        visited.add(cursor);
    } while (cursor && !signal?.aborted);
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    return [...contacts.values()];
}

export async function saveContact(userId: string): Promise<UserProfile> {
    return (await apiRequest<{ contact: UserProfile }>(`${path}/${encodeURIComponent(userId)}`, { method: 'PUT' })).contact;
}

export async function removeContact(userId: string): Promise<void> {
    await apiRequest(`${path}/${encodeURIComponent(userId)}`, { method: 'DELETE' });
}
