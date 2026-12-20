import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    clearAccessToken,
    createAuthClient,
    getAccessToken,
    setAccessToken,
    subscribeAccessToken,
    type AuthRequest,
} from './client';
import { getAccessToken as getUiAccessToken } from './session/accessToken';
import { getTranslatedAuthStepLayout } from './features/auth/model/getTranslatedAuthStepLayout';
import { authTranslationKeys } from './i18n';

const translations = {
    ...Object.fromEntries(authTranslationKeys.map((key) => [key, key])),
    'auth.resendCodeIn': 'Countdown: {seconds}',
};

describe('auth client', () => {
    const request = vi.fn<AuthRequest>();
    const client = createAuthClient(request as AuthRequest);

    beforeEach(() => {
        request.mockReset();
        clearAccessToken();
    });

    afterEach(() => {
        clearAccessToken();
        vi.useRealTimers();
    });

    it.each(['phone', 'otp'] as const)('loads the %s layout for the requested locale', async (type) => {
        const fallback = getTranslatedAuthStepLayout(type, { locale: 'en', messages: translations });
        const layout = {
            ...fallback,
            revision: 'published-en',
            brand: {
                ...fallback.brand,
                image: {
                    light: 'https://media.example.com/unison-light.svg',
                    dark: 'https://media.example.com/unison-dark.svg',
                },
            },
        };
        request.mockResolvedValue(layout);
        const signal = new AbortController().signal;

        await expect(client.getStepLayout({ type, locale: 'en-US', signal })).resolves.toEqual(layout);
        expect(request).toHaveBeenCalledWith(`/bdui/layout/auth-step?type=${type}&locale=en-US&schemaVersion=1`, {
            method: 'GET',
            signal,
        });
        expect(fallback.brand.title).toBe('STREAM');
        request.mockResolvedValueOnce({
            ...layout, pageTitle: 'Sign in | Unison',
            brand: { ...layout.brand, title: 'Unison', alt: 'Unison' },
        });
        await expect(client.getStepLayout({ type, locale: 'en', signal })).resolves.toMatchObject({
            pageTitle: 'Sign in | STREAM', brand: { title: 'STREAM', alt: 'STREAM' },
        });
    });

    it('renders Tanker copy over a publication in the same locale and retains published branding', () => {
        const published = {
            ...getTranslatedAuthStepLayout('phone', { locale: 'en', messages: translations }),
            revision: 'published-en',
            brand: {
                title: 'Unison Workplace',
                alt: 'Unison Workplace',
                image: { light: 'light.svg', dark: 'dark.svg' },
            },
        };
        const messages = { ...translations, 'auth.login': 'Sign in', 'auth.nextStep': 'Request code' };

        expect(getTranslatedAuthStepLayout('phone', { locale: 'en', messages }, published)).toMatchObject({
            revision: published.revision,
            brand: published.brand,
            pageTitle: 'Sign in | Unison Workplace',
            phone: { key: 'phone', submit: { key: 'sendOtp', label: 'Request code' } },
        });
    });

    it('loads the exact Tanker locale before trying its base language', async () => {
        request.mockRejectedValueOnce({ statusCode: 404 }).mockResolvedValueOnce(translations);
        const signal = new AbortController().signal;

        await expect(client.getTranslations('en-us', signal)).resolves.toEqual({
            locale: 'en', messages: translations,
        });
        expect(request).toHaveBeenNthCalledWith(1, '/tanker/translations/auth/en-us', { method: 'GET', signal });
        expect(request).toHaveBeenNthCalledWith(2, '/tanker/translations/auth/en', { method: 'GET', signal });
    });

    it('reads Tanker’s default when the requested locale is unknown', async () => {
        request.mockRejectedValueOnce({ statusCode: 404 })
            .mockResolvedValueOnce({ defaultLocale: 'fr' })
            .mockResolvedValueOnce(translations);

        await expect(client.getTranslations('unknown')).resolves.toEqual({
            locale: 'fr', messages: translations,
        });
        expect(request.mock.calls.map(([path]) => path)).toEqual([
            '/tanker/translations/auth/unknown', '/tanker/locales', '/tanker/translations/auth/fr',
        ]);
    });

    it('preserves the casing of a registered locale', async () => {
        request.mockResolvedValue(translations);

        await expect(client.getTranslations('pt-BR')).resolves.toEqual({
            locale: 'pt-BR', messages: translations,
        });
        expect(request).toHaveBeenCalledOnce();
        expect(request).toHaveBeenCalledWith('/tanker/translations/auth/pt-BR', { method: 'GET', signal: undefined });
    });

    it('rejects Tanker catalogs with incomplete form text', async () => {
        request.mockResolvedValue({ 'auth.loading': 'Loading' });

        await expect(client.getTranslations('en')).rejects.toThrow('Incomplete auth translation catalog');
    });

    it('rejects the wrong step and an incomplete response', async () => {
        request.mockResolvedValueOnce({ type: 'phone', schemaVersion: 1 });
        request.mockResolvedValueOnce({ type: 'otp', schemaVersion: 1, locale: 'en' });

        await expect(client.getStepLayout({ type: 'otp', locale: 'en' })).rejects.toThrow('Unexpected auth step layout');
        await expect(client.getStepLayout({ type: 'otp', locale: 'en' })).rejects.toThrow('Incomplete auth step layout');
    });

    it('refreshes a missing token and shares it with the login UI', async () => {
        request.mockResolvedValue({ accessToken: 'refreshed-token' });
        const listener = vi.fn();
        const unsubscribe = subscribeAccessToken(listener);

        try {
            await expect(client.ensureAccessToken()).resolves.toBe('refreshed-token');
            expect(request).toHaveBeenCalledWith('/auth/refresh', { method: 'POST' });
            expect(getAccessToken()).toBe('refreshed-token');
            expect(getUiAccessToken()).toBe('refreshed-token');
            expect(listener).toHaveBeenCalledOnce();
        } finally {
            unsubscribe();
        }
    });

    it('reuses an existing token without refreshing the session', async () => {
        setAccessToken('existing-token');

        await expect(client.ensureAccessToken()).resolves.toBe('existing-token');
        expect(request).not.toHaveBeenCalled();
    });

    it('returns to the guest state when refresh fails', async () => {
        request.mockRejectedValue(new Error('Offline'));

        await expect(client.ensureAccessToken()).resolves.toBeNull();
        expect(getAccessToken()).toBeNull();
    });

    it('stops waiting for refresh and ignores a late token', async () => {
        vi.useFakeTimers();
        let completeRefresh!: (value: { accessToken: string }) => void;
        request.mockReturnValue(new Promise((resolve) => { completeRefresh = resolve; }));

        const token = client.ensureAccessToken();
        await vi.advanceTimersByTimeAsync(8_000);
        await expect(token).resolves.toBeNull();

        completeRefresh({ accessToken: 'late-token' });
        await Promise.resolve();
        expect(getAccessToken()).toBeNull();
    });

    it('clears the shared token when logout fails', async () => {
        setAccessToken('existing-token');
        request.mockRejectedValue(new Error('Offline'));

        await expect(client.logoutSession()).resolves.toBeUndefined();
        expect(request).toHaveBeenCalledWith('/auth/logout', { method: 'POST' });
        expect(getUiAccessToken()).toBeNull();
    });
});
