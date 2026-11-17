import type { FC } from 'react';
import type { LocaleOption, Translations } from './tanker';

export type SettingsLocale = string;

/** The host supplies the tanker catalog, locale options, persistence, and navigation. */
export interface SettingsPageProps {
    locale: SettingsLocale;
    messages: Translations;
    localeOptions: readonly LocaleOption[];
    onLocaleChange: (locale: SettingsLocale) => Promise<void>;
    onBack: () => void;
}

export interface SettingsDesktopModule {
    SETTINGS_CONTRACT_VERSION: 2;
    DesktopSettingsPage: FC<SettingsPageProps>;
}

export interface SettingsMobileModule {
    SETTINGS_CONTRACT_VERSION: 2;
    MobileSettingsPage: FC<SettingsPageProps>;
}
