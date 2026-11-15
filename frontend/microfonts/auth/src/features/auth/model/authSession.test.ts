import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const STORAGE_KEY = 'unison.auth.flow';

function createSessionStorage(): Storage {
    const values = new Map<string, string>();

    return {
        get length() {
            return values.size;
        },
        clear: () => values.clear(),
        getItem: (key) => values.get(key) ?? null,
        key: (index) => [...values.keys()][index] ?? null,
        removeItem: (key) => { values.delete(key); },
        setItem: (key, value) => { values.set(key, value); },
    };
}

describe('auth session persistence', () => {
    beforeEach(() => {
        vi.resetModules();
        vi.stubGlobal('sessionStorage', createSessionStorage());
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('preserves the phone, country and OTP step under the existing storage key', async () => {
        const session = await import('./authSession');
        const saved = { step: 2 as const, countryCode: 'RU', phone: '9991234567' };

        session.updateAuthSession(() => saved);

        expect(JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null')).toEqual(saved);

        vi.resetModules();
        const restoredSession = await import('./authSession');

        expect(restoredSession.getAuthSessionSnapshot()).toEqual(saved);
    });

    it.each([
        { step: 1 as const, countryCode: 'RU', phone: '999' },
        { step: 2 as const, countryCode: 'RU', phone: '9991234567', resendAvailableAt: 60_000 },
    ])('restores the active step with its saved data: %j', async (saved) => {
        const session = await import('./authSession');
        session.updateAuthSession(() => saved);

        vi.resetModules();
        const restoredSession = await import('./authSession');

        expect(restoredSession.getAuthSessionSnapshot()).toEqual(saved);
    });

    it.each([
        { countryCode: '', phone: '9991234567' },
        { countryCode: 'RU', phone: '' },
        { countryCode: '', phone: '' },
    ])('returns an incomplete OTP step to the phone step: %j', async (fields) => {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ step: 2, ...fields }));
        const session = await import('./authSession');

        expect(session.getAuthSessionSnapshot()).toEqual({ step: 1, ...fields });
    });

    it.each([
        '{invalid JSON',
        JSON.stringify({ step: 3, countryCode: 'RU', phone: '9991234567' }),
        JSON.stringify({ step: 2, countryCode: 'RU' }),
    ])('starts at the phone step when the saved session is invalid: %s', async (saved) => {
        sessionStorage.setItem(STORAGE_KEY, saved);
        const session = await import('./authSession');

        expect(session.getAuthSessionSnapshot()).toEqual({
            step: 1,
            countryCode: '',
            phone: '',
        });
    });

    it('clears the persisted flow and notifies subscribers with the reset session', async () => {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify({
            step: 2,
            countryCode: 'RU',
            phone: '9991234567',
        }));
        const session = await import('./authSession');
        session.getAuthSessionSnapshot();
        const listener = vi.fn(() => session.getAuthSessionSnapshot());
        const unsubscribe = session.subscribeAuthSession(listener);

        session.clearAuthSession();

        expect(sessionStorage.getItem(STORAGE_KEY)).toBeNull();
        expect(session.getAuthSessionSnapshot()).toEqual(session.defaultAuthSession);
        expect(listener).toHaveBeenCalledTimes(1);
        expect(listener).toHaveReturnedWith(session.defaultAuthSession);

        unsubscribe();
        session.clearAuthSession();

        expect(listener).toHaveBeenCalledTimes(1);
    });
});
