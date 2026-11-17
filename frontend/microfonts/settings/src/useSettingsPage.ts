import { useEffect, useState } from 'react';
import type { SettingsPageProps } from '../../../contracts/settings';

export function useSettingsPage({
    locale, messages, localeOptions, onLocaleChange, onBack,
}: SettingsPageProps) {
    const [languageChangePending, setLanguageChangePending] = useState(false);
    const [languageChangeFailed, setLanguageChangeFailed] = useState(false);

    useEffect(() => {
        document.title = `${messages.title} | Unison`;
    }, [messages.title]);

    async function changeLocale(nextLocale: string) {
        setLanguageChangePending(true);
        setLanguageChangeFailed(false);
        try {
            await onLocaleChange(nextLocale);
        } catch {
            setLanguageChangeFailed(true);
        } finally {
            setLanguageChangePending(false);
        }
    }

    return {
        title: messages.title,
        backLabel: messages.back,
        languageLabel: messages.language,
        languageHint: messages.languageHint,
        languageOptions: localeOptions.map(({ locale, label }) => ({ value: locale, label })),
        languageChangePending,
        languageChangeError: languageChangeFailed ? messages.localeChangeError : undefined,
        locale,
        onLocaleChange: changeLocale,
        onBack,
    };
}
