export type Translations = Readonly<Record<string, string>>;

export interface LocaleOption {
    locale: string;
    label: string;
}

export interface Locales {
    defaultLocale: string;
    locales: LocaleOption[];
}

async function fetchTanker(apiOrigin: string, path: string, signal?: AbortSignal): Promise<unknown> {
    const controller = new AbortController();
    const abort = () => controller.abort();
    const timeout = setTimeout(abort, 10_000);
    if (signal?.aborted) abort();
    signal?.addEventListener('abort', abort, { once: true });

    try {
        const response = await fetch(`${apiOrigin.replace(/\/$/, '')}${path}`, {
            signal: controller.signal,
            headers: { Accept: 'application/json' },
        });
        if (!response.ok) {
            throw new Error(`Tanker request failed (${response.status}): ${path}`);
        }
        return await response.json();
    } finally {
        clearTimeout(timeout);
        signal?.removeEventListener('abort', abort);
    }
}

function isObject(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isLocaleOption(value: unknown): value is LocaleOption {
    return isObject(value) && typeof value.locale === 'string' && typeof value.label === 'string';
}

export async function fetchLocales(apiOrigin: string, signal?: AbortSignal): Promise<Locales> {
    const data = await fetchTanker(apiOrigin, '/tanker/locales', signal);
    if (!isObject(data) || typeof data.defaultLocale !== 'string' || !Array.isArray(data.locales)
        || !data.locales.every(isLocaleOption) || !data.locales.some(({ locale }) => locale === data.defaultLocale)) {
        throw new Error('Invalid locale list from Tanker');
    }
    return { defaultLocale: data.defaultLocale, locales: data.locales };
}

export function translationCatalogPath(namespace: string, locale: string): string {
    return `/tanker/translations/${encodeURIComponent(namespace)}/${encodeURIComponent(locale)}`;
}

export function isTranslations(data: unknown): data is Translations {
    return isObject(data) && Object.values(data).every((value) => typeof value === 'string');
}

export async function fetchTranslations(
    apiOrigin: string,
    namespace: string,
    locale: string,
    signal?: AbortSignal,
): Promise<Translations> {
    const data = await fetchTanker(apiOrigin, translationCatalogPath(namespace, locale), signal);
    if (!isTranslations(data)) {
        throw new Error(`Invalid ${namespace} catalog from Tanker for ${locale}`);
    }
    return data;
}
