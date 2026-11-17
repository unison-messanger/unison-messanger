import type { AuthRequest, AuthTranslations } from '../../../../contracts/auth';
import { isTranslations, translationCatalogPath } from '../../../../contracts/tanker';
import { authTranslationKeys, normalizeAuthLocale } from '../i18n';

export async function getAuthTranslations(
    request: AuthRequest,
    locale: string,
    signal?: AbortSignal,
): Promise<AuthTranslations> {
    const requested = locale.trim();
    const normalized = normalizeAuthLocale(requested);
    const candidates = new Set([requested, normalized, normalized.split('-')[0]].filter(Boolean));
    const options = { method: 'GET', signal };

    const loadCatalog = async (candidate: string): Promise<AuthTranslations> => {
        const messages: unknown = await request(translationCatalogPath('auth', candidate), options);
        if (!isTranslations(messages) || !authTranslationKeys.every((key) => messages[key]?.trim())
            || !messages['auth.resendCodeIn'].includes('{seconds}')) {
            throw new Error('Incomplete auth translation catalog');
        }

        return { locale: candidate, messages };
    };

    for (const candidate of candidates) {
        try {
            return await loadCatalog(candidate);
        } catch (error) {
            if (signal?.aborted || typeof error !== 'object' || error === null
                || !('statusCode' in error) || error.statusCode !== 404) {
                throw error;
            }
        }
    }

    const locales: unknown = await request('/tanker/locales', options);
    if (typeof locales !== 'object' || locales === null || !('defaultLocale' in locales)
        || typeof locales.defaultLocale !== 'string' || !locales.defaultLocale) {
        throw new Error('Invalid default locale from Tanker');
    }
    return loadCatalog(locales.defaultLocale);
}
