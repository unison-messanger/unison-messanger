import { describe, expect, it, vi } from 'vitest';
import type { UserProfile } from '@/entities/user';
import { createGroupFromContacts, GroupSelectionError, MAX_GROUP_MEMBERS } from './groupSelection';
const user = (id: string) => ({ id } as UserProfile);
function actions(ids = ['alice', 'bob']) {
    return { loadContacts: vi.fn().mockResolvedValue(ids.map(user)), createGroup: vi.fn().mockResolvedValue('room') };
}
describe('creating a group from saved contacts', () => {
    it('sends a trimmed title and unique contacts, excluding the viewer', async () => {
        const api = actions();
        await expect(createGroupFromContacts('  Team  ', ['owner', 'alice', 'alice', 'bob'], 'owner', api)).resolves.toBe('room');
        expect(api.createGroup).toHaveBeenCalledExactlyOnceWith('Team', ['alice', 'bob']);
    });
    it('checks a fresh contact list and rejects a removed contact', async () => {
        const api = actions(['alice']);
        await expect(createGroupFromContacts('Team', ['alice', 'bob'], 'owner', api)).rejects.toMatchObject({ reason: 'contactsChanged' });
        expect(api.loadContacts).toHaveBeenCalledOnce();
        expect(api.createGroup).not.toHaveBeenCalled();
    });
    it('does not create if contacts cannot be verified', async () => {
        const api = actions();
        api.loadContacts.mockRejectedValue(new Error('offline'));
        await expect(createGroupFromContacts('Team', ['alice'], 'owner', api)).rejects.toThrow('offline');
        expect(api.createGroup).not.toHaveBeenCalled();
    });
    it.each([
        ['empty title', '  ', ['alice']], ['empty selection', 'Team', []],
        ['only self', 'Team', ['owner']], ['long title', 'a'.repeat(101), ['alice']],
        ['too many members', 'Team', Array.from({ length: MAX_GROUP_MEMBERS + 1 }, (_, index) => String(index))],
    ])('rejects %s before requests', async (_label, title, ids) => {
        const api = actions();
        await expect(createGroupFromContacts(title as string, ids as string[], 'owner', api)).rejects.toBeInstanceOf(GroupSelectionError);
        expect(api.loadContacts).not.toHaveBeenCalled();
        expect(api.createGroup).not.toHaveBeenCalled();
    });
});
