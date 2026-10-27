import type { Locale } from '@/shared/config/i18n';
import { en, ru } from '@/shared/i18n/dictionaries';
import type { Dictionary, TranslationKey } from '@/shared/i18n/types';

const dictionaries: Record<Locale, Dictionary> = {
    en,
    ru,
};

export function getDictionary(locale: Locale): Dictionary {
    return dictionaries[locale];
}

export function createTranslator(dictionary: Dictionary) {
    return (key: TranslationKey) => {
        const [section, field] = key.split('.') as [keyof Dictionary, string];
        const value = dictionary[section]?.[field as keyof Dictionary[typeof section]];

        return typeof value === 'string' ? value : key;
    };
}
