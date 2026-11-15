import type { FC } from 'react';

export type SettingsLocale = 'ru' | 'en';

/** The host owns locale persistence and navigation. */
export interface SettingsPageProps {
    locale: SettingsLocale;
    onLocaleChange: (locale: SettingsLocale) => void;
    onBack: () => void;
}

/** Version 1 stays compatible with independently built hosts. */
export interface SettingsDesktopModule {
    SETTINGS_CONTRACT_VERSION: 1;
    DesktopSettingsPage: FC<SettingsPageProps>;
}

export interface SettingsMobileModule {
    SETTINGS_CONTRACT_VERSION: 1;
    MobileSettingsPage: FC<SettingsPageProps>;
}
