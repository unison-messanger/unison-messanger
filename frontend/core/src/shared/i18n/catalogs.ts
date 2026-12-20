import { getApiBaseUrl } from '@/shared/config/api';
import { fetchLocales, fetchTranslations, type LocaleOption, type Translations } from '../../../../contracts/tanker';

export const LOCALE_STORAGE_KEY = 'unison-locale';

interface LocaleCatalogs {
    locale: string;
    messages: Translations;
    settingsMessages: Translations;
}

export interface InitialI18n {
    catalogs: LocaleCatalogs;
    localeOptions: LocaleOption[];
}

export async function loadLocale(locale: string, signal?: AbortSignal): Promise<LocaleCatalogs> {
    const apiOrigin = getApiBaseUrl();
    const [messages, settingsMessages] = await Promise.all([
        fetchTranslations(apiOrigin, 'core', locale, signal),
        fetchTranslations(apiOrigin, 'settings', locale, signal),
    ]);
    return { locale, messages, settingsMessages };
}

export async function loadInitialI18n(): Promise<InitialI18n> {
    const { defaultLocale, locales } = await fetchLocales(getApiBaseUrl());
    let storedLocale: string | null = null;
    try {
        storedLocale = localStorage.getItem(LOCALE_STORAGE_KEY);
    } catch {
        // Browsers can deny storage access even when the network is available.
    }
    const locale = locales.find((option) => option.locale === storedLocale)?.locale ?? defaultLocale;
    return { catalogs: await loadLocale(locale), localeOptions: locales };
}
