import type { UserProfile } from '@/entities/user';
import type { ContactGroup, ContactItem } from '@unison-messanger/ui-kit';

export function toContactItem(user: UserProfile): ContactItem {
    return { id: user.id, name: user.displayName || user.username || user.id,
        detail: user.username ? `@${user.username}` : user.id, avatarSrc: user.avatar };
}
export function groupContacts(users: UserProfile[], locale: string): ContactGroup[] {
    const collator = new Intl.Collator(locale, { sensitivity: 'base', numeric: true });
    const groups = new Map<string, ContactItem[]>();
    const items = users.map(toContactItem).sort((a, b) => collator.compare(a.name, b.name));
    for (const item of items) {
        const first = Array.from(item.name.trim())[0]?.toLocaleUpperCase(locale) ?? '#';
        const letter = /\p{L}/u.test(first) ? first : '#';
        const contacts = groups.get(letter) ?? [];
        contacts.push(item);
        groups.set(letter, contacts);
    }
    return [...groups].sort(([a], [b]) => a === '#' ? 1 : b === '#' ? -1 : collator.compare(a, b))
        .map(([letter, contacts]) => ({ letter, contacts }));
}
