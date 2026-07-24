'use client';

import { createContext, useContext } from 'react';
import type { Locale } from '@/shared/config/i18n';
import type { TranslationKey } from '@/shared/i18n/types';

export interface I18nContextValue {
    locale: Locale;
    setLocale: (locale: Locale) => void;
    t: (key: TranslationKey) => string;
}

export const I18nContext = createContext<I18nContextValue | null>(null);

export function useTranslation() {
    const context = useContext(I18nContext);

    if (!context) {
        throw new Error('useTranslation must be used within I18nProvider');
    }

    return context;
}
