import { expect, it } from 'vitest';
import type { UserProfile } from '@/entities/user';
import { groupContacts } from './contactData';
it('groups Cyrillic names alphabetically and keeps searchable IDs for unnamed users', () => {
    const result = groupContacts([
        { id: 'm', displayName: 'Мария' }, { id: 'a', displayName: 'Анна' },
        { id: 'a2', displayName: 'Алиса' }, { id: '123', displayName: '', username: '' },
    ] as UserProfile[], 'ru');
    expect(result.map(group => group.letter)).toEqual(['А', 'М', '#']);
    expect(result[0].contacts.map(contact => contact.name)).toEqual(['Алиса', 'Анна']);
    expect(result.at(-1)?.contacts[0]).toMatchObject({ name: '123', detail: '123' });
});
