import { useEffect, useState } from 'react';
import type { SettingsPageProps } from '../../../contracts/settings';
import type { SettingsMenuItem } from '@unison-messanger/ui-kit';
import { settingsLabels } from './settingsLabels';

export function useSettingsPage(props: SettingsPageProps) {
    const { locale, messages, localeOptions, onLocaleChange, onBack, profile, onOpenProfile, onEditProfile, security, notifications, appearance, onLogout } = props;
    const copy = settingsLabels(props);
    const [languageChangePending, setLanguageChangePending] = useState(false);
    const [languageChangeFailed, setLanguageChangeFailed] = useState(false);
    const [section, setSection] = useState<string | null>(null);
    const [logoutPending, setLogoutPending] = useState(false);
    const [logoutFailed, setLogoutFailed] = useState(false);
    const [deviceCount, setDeviceCount] = useState<number>();
    useEffect(() => {
        if (!security || section) return;
        let active = true;
        void security.readSessions().then(sessions => { if (active) setDeviceCount(sessions.length); }).catch(() => {});
        return () => { active = false; };
    }, [security, section]);
    const groups: SettingsMenuItem[][] = [];
    if (profile && onOpenProfile) groups.push([{ id: 'profile', label: copy.profile, icon: 'profile' }]);
    if (security) groups.push([{ id: 'devices', label: copy.devices, icon: 'devices', value: deviceCount?.toString() }]);
    const preferences: SettingsMenuItem[] = [];
    if (notifications) preferences.push({ id: 'notifications', label: messages['settings.notifications.title'], icon: 'notifications' });
    if (security) preferences.push({ id: 'security', label: copy.security, icon: 'security' });
    if (appearance) preferences.push({ id: 'appearance', label: copy.appearance, icon: 'appearance', value: copy[appearance.theme] });
    preferences.push({ id: 'language', label: messages.language, icon: 'language', value: localeOptions.find(option => option.locale === locale)?.label });
    groups.push(preferences, [{ id: 'help', label: copy.help, icon: 'help' }]);

    async function logout() {
        if (!onLogout || logoutPending) return;
        setLogoutPending(true);
        setLogoutFailed(false);
        try { await onLogout(); }
        catch { setLogoutFailed(true); }
        finally { setLogoutPending(false); }
    }

    useEffect(() => {
        document.title = `${messages.title} | STREAM`;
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
        onBack: () => { if (section) setSection(null); else onBack(); },
        groups,
        activeSection: section ? { id: section, title: groups.flat().find(item => item.id === section)?.label ?? messages.title } : null,
        onSectionChange: (id: string) => { if (id === 'profile') onOpenProfile?.(); else setSection(id); },
        profile: profile ? {
            ...profile, photosLabel: copy.photos, previousPhotoLabel: copy.previousPhoto,
            nextPhotoLabel: copy.nextPhoto, photoPositionLabel: copy.photoPosition,
            editLabel: copy.edit, changePhotoLabel: copy.changePhoto, onOpen: onOpenProfile, onEdit: onEditProfile,
        } : undefined,
        logoutLabel: logoutPending ? copy.loggingOut : copy.logout,
        logoutPending,
        logoutError: logoutFailed ? copy.logoutFailed : undefined,
        onLogout: onLogout ? () => { void logout(); } : undefined,
    };
}
