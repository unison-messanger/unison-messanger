import { useCallback, useEffect, useMemo, useRef, useState, type FC, type ReactNode } from 'react';
import { createTranslator, I18nContext, loadLocale, LOCALE_STORAGE_KEY, type InitialI18n } from '@/shared/i18n';

interface I18nProviderProps {
    initialI18n: InitialI18n;
    children: ReactNode;
}

export const I18nProvider: FC<I18nProviderProps> = ({ initialI18n, children }) => {
    const { localeOptions } = initialI18n;
    const [catalogs, setCatalogs] = useState(initialI18n.catalogs);
    const changeRequest = useRef<AbortController | null>(null);

    useEffect(() => {
        document.documentElement.lang = catalogs.locale;
    }, [catalogs.locale]);

    useEffect(() => () => changeRequest.current?.abort(), []);

    const setLocale = useCallback(async (locale: string) => {
        if (!localeOptions.some((option) => option.locale === locale)) {
            throw new Error(`Unknown locale: ${locale}`);
        }
        changeRequest.current?.abort();
        if (locale === catalogs.locale) return;

        const request = new AbortController();
        changeRequest.current = request;

        try {
            const nextCatalogs = await loadLocale(locale, request.signal);
            if (request.signal.aborted) return;

            try {
                localStorage.setItem(LOCALE_STORAGE_KEY, locale);
            } catch {
                // Keep the new language for this tab when storage is disabled.
            }
            setCatalogs(nextCatalogs);
        } finally {
            request.abort();
            if (changeRequest.current === request) changeRequest.current = null;
        }
    }, [catalogs.locale, localeOptions]);

    const value = useMemo(() => ({
        locale: catalogs.locale,
        localeOptions,
        settingsMessages: catalogs.settingsMessages,
        setLocale,
        t: createTranslator(catalogs.messages),
    }), [catalogs, localeOptions, setLocale]);

    return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};
