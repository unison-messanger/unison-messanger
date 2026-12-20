import { afterEach, describe, expect, it, vi } from 'vitest';
import { LOCALE_STORAGE_KEY, loadInitialI18n } from './catalogs';
import { createTranslator } from './lib/translator';

const apiOrigin = 'https://api.example.test';
const locales = {
    defaultLocale: 'ru',
    locales: [
        { locale: 'ru', label: 'Русский' },
        { locale: 'en', label: 'English' },
        { locale: 'pt-BR', label: 'Português' },
    ],
};

function mockRequests(storedLocale: string, catalogResponse: () => Response) {
    vi.stubEnv('PUBLIC_API_URL', apiOrigin);
    const getItem = vi.fn().mockReturnValue(storedLocale);
    vi.stubGlobal('localStorage', { getItem });
    const fetch = vi.fn(async (url: string) => url.endsWith('/locales') ? Response.json(locales) : catalogResponse());
    vi.stubGlobal('fetch', fetch);
    return { fetch, getItem };
}

describe('Tanker catalogs', () => {
    afterEach(() => {
        vi.unstubAllEnvs();
        vi.unstubAllGlobals();
    });

    it('loads only the saved locale, including a language added on the server', async () => {
        const messages = { 'messenger.chats': 'Conversas' };
        const { fetch, getItem } = mockRequests('pt-BR', () => Response.json(messages));

        const result = await loadInitialI18n();

        expect(getItem).toHaveBeenCalledWith(LOCALE_STORAGE_KEY);
        expect(result.localeOptions).toEqual(locales.locales);
        expect(result.catalogs.locale).toBe('pt-BR');
        expect(createTranslator(result.catalogs.messages)('messenger.chats')).toBe('Conversas');
        expect(fetch.mock.calls.map(([url]) => url)).toEqual([
            `${apiOrigin}/tanker/locales`,
            `${apiOrigin}/tanker/translations/core/pt-BR`,
            `${apiOrigin}/tanker/translations/settings/pt-BR`,
        ]);
    });

    it('uses the server default when a previously saved locale is unavailable', async () => {
        mockRequests('de', () => Response.json({ 'messenger.chats': 'Чаты' }));

        expect((await loadInitialI18n()).catalogs.locale).toBe('ru');
    });

    it('can still start in the default language when the browser blocks storage', async () => {
        const { getItem } = mockRequests('en', () => Response.json({ 'messenger.chats': 'Чаты' }));
        getItem.mockImplementation(() => { throw new DOMException('Denied', 'SecurityError'); });
        expect((await loadInitialI18n()).catalogs.locale).toBe('ru');
    });

    it('reports an unavailable catalog to the app startup handler', async () => {
        mockRequests('en', () => new Response(null, { status: 503 }));

        await expect(loadInitialI18n()).rejects.toThrow('Tanker request failed (503)');
    });
});
