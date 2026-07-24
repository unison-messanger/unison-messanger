export const LOCALES = ['ru', 'en'] as const;

export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = 'ru';

export const LOCALE_STORAGE_KEY = 'unison-locale';

export const LOCALE_OPTIONS: { value: Locale; label: string }[] = [
    { value: 'ru', label: 'Русский' },
    { value: 'en', label: 'English' },
];

export function isLocale(value: string): value is Locale {
    return LOCALES.includes(value as Locale);
}
