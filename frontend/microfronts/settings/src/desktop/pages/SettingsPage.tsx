import { useEffect, type FC } from 'react';
import { DesktopSettingsView } from '@unison-messanger/ui-kit';
import '@unison-messanger/ui-kit/styles.css';
import type { SettingsPageProps } from '../../../../../contracts/settings';
import { getSettingsMessages, isSettingsLocale, languageOptions } from '../../i18n';

export const SettingsPage: FC<SettingsPageProps> = ({ locale, onLocaleChange, onBack }) => {
    const messages = getSettingsMessages(locale);

    useEffect(() => {
        document.title = `${messages.title} | Unison`;
    }, [messages.title]);

    return (
        <DesktopSettingsView
            title={messages.title}
            backLabel={messages.back}
            languageLabel={messages.language}
            languageHint={messages.languageHint}
            languageOptions={languageOptions}
            locale={locale}
            onLocaleChange={(value) => {
                if (isSettingsLocale(value)) onLocaleChange(value);
            }}
            onBack={onBack}
        />
    );
};
