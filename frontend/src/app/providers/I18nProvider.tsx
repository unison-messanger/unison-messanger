'use client';

import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import {
    DEFAULT_LOCALE,
    isLocale,
    LOCALE_STORAGE_KEY,
    type Locale,
} from '@/shared/config/i18n';
import {
    createTranslator,
    getDictionary,
    I18nContext,
    type I18nContextValue,
} from '@/shared/i18n';

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
    listeners.add(listener);

    return () => {
        listeners.delete(listener);
    };
}

function getLocaleSnapshot(): Locale {
    const storedLocale = localStorage.getItem(LOCALE_STORAGE_KEY);

    if (storedLocale && isLocale(storedLocale)) {
        return storedLocale;
    }

    return DEFAULT_LOCALE;
}

function getServerLocaleSnapshot(): Locale {
    return DEFAULT_LOCALE;
}

function emitLocaleChange() {
    listeners.forEach((listener) => listener());
}

function persistLocale(locale: Locale) {
    localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    document.documentElement.lang = locale;
    emitLocaleChange();
}

interface I18nProviderProps {
    children: React.ReactNode;
}

export const I18nProvider = ({ children }: I18nProviderProps) => {
    const locale = useSyncExternalStore(
        subscribe,
        getLocaleSnapshot,
        getServerLocaleSnapshot,
    );

    const setLocale = useCallback((nextLocale: Locale) => {
        persistLocale(nextLocale);
    }, []);

    useEffect(() => {
        document.documentElement.lang = locale;
    }, [locale]);

    const value = useMemo<I18nContextValue>(() => {
        const dictionary = getDictionary(locale);

        return {
            locale,
            setLocale,
            t: createTranslator(dictionary),
        };
    }, [locale, setLocale]);

    return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};
