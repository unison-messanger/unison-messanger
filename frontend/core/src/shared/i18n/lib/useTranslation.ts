import { createContext, useContext } from 'react';
import type { LocaleOption, Translations } from '../../../../../contracts/tanker';
import type { TranslationKey } from '../types';

export interface I18nContextValue {
    locale: string;
    localeOptions: readonly LocaleOption[];
    settingsMessages: Translations;
    setLocale: (locale: string) => Promise<void>;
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
