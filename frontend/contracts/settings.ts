import type { FC } from 'react';
import type { LocaleOption, Translations } from './tanker';

export type SettingsLocale = string;

export interface SecondFactorSettings {
    enabled: boolean;
    setupSecret?: string;
    recoveryCodes?: string[];
}

export interface DeviceSession {
    id: string;
    userAgent: string;
    createdAt: string;
    lastSeenAt: string;
    current: boolean;
}

export interface SecuritySettingsActions {
    read: () => Promise<SecondFactorSettings>;
    readFingerprint: () => Promise<string>;
    readSessions: () => Promise<DeviceSession[]>;
    revokeSession: (id: string) => Promise<void>;
    readEncryptionDevices: () => Promise<Array<{ id: string; createdAt?: string }>>;
    revokeEncryptionDevice: (id: string) => Promise<void>;
    manage: (action: 'start' | 'confirm' | 'disable', code?: string) => Promise<SecondFactorSettings>;
}

export interface NotificationsSettingsActions {
    unreadBadges: boolean;
    browserAlerts: boolean;
    browserAlertsAvailable: boolean;
    setUnreadBadges: (enabled: boolean) => void;
    setBrowserAlerts: (enabled: boolean) => Promise<boolean>;
}

/** The host supplies the tanker catalog, locale options, persistence, and navigation. */
export interface SettingsPageProps {
    locale: SettingsLocale;
    messages: Translations;
    localeOptions: readonly LocaleOption[];
    onLocaleChange: (locale: SettingsLocale) => Promise<void>;
    onBack: () => void;
    onLogout?: () => Promise<void>;
    security?: SecuritySettingsActions;
    notifications?: NotificationsSettingsActions;
    profile?: {
        displayName: string;
        username?: string;
        avatars: Array<{ id: string; src: string }>;
    };
    onOpenProfile?: () => void;
    onEditProfile?: () => void;
    appearance?: {
        theme: 'system' | 'light' | 'dark';
        onThemeChange: (theme: 'system' | 'light' | 'dark') => void;
    };
}

export interface SettingsDesktopModule {
    SETTINGS_CONTRACT_VERSION: 2;
    DesktopSettingsPage: FC<SettingsPageProps>;
}

export interface SettingsMobileModule {
    SETTINGS_CONTRACT_VERSION: 2;
    MobileSettingsPage: FC<SettingsPageProps>;
}
