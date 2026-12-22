import type { UserProfile } from '@/entities/user';

export const MAX_GROUP_MEMBERS = 255;

export class GroupSelectionError extends Error {
    constructor(public readonly reason: 'invalid' | 'contactsChanged') { super(reason); }
}

/** Resolve membership against a fresh contact list before sending the request. */
export async function createGroupFromContacts(name: string, memberIds: string[], viewerId: string, actions: {
    loadContacts: () => Promise<UserProfile[]>;
    createGroup: (name: string, ids: string[]) => Promise<string>;
}) {
    const ids = [...new Set(memberIds)].filter(id => id !== viewerId);
    const title = name.trim();
    if (!title || Array.from(title).length > 100 || ids.length < 1 || ids.length > MAX_GROUP_MEMBERS) throw new GroupSelectionError('invalid');
    const savedIds = new Set((await actions.loadContacts()).map(contact => contact.id));
    if (ids.some(id => !savedIds.has(id))) throw new GroupSelectionError('contactsChanged');
    return actions.createGroup(title, ids);
}
