import { lazy, type FC } from 'react';
import { useNavigate } from 'react-router';
import { SettingsRemoteBoundary } from '@/app/layouts/SettingsRemoteBoundary';
import { useNotificationSettings } from '@/features/notifications/useNotificationSettings';
import { securitySettingsActions } from '@/features/security/securitySettingsActions';
import { useLogout } from '@/features/security/useLogout';
import { useTranslation } from '@/shared/i18n';

const RemoteSettingsPage = lazy(async () => {
    const remote = await import('settings/desktop');
    if (remote.SETTINGS_CONTRACT_VERSION !== 2) throw new Error('Unsupported settings remote contract');
    return { default: remote.DesktopSettingsPage };
});

export const SettingsPage: FC = () => {
    const { locale, localeOptions, settingsMessages, setLocale } = useTranslation();
    const navigate = useNavigate();
    const notifications = useNotificationSettings();
    const onLogout = useLogout();

    return (
        <SettingsRemoteBoundary>
            <RemoteSettingsPage
                locale={locale}
                localeOptions={localeOptions}
                messages={settingsMessages}
                onLocaleChange={setLocale}
                security={securitySettingsActions}
                onLogout={onLogout}
                notifications={notifications}
                onBack={() => navigate('/')}
            />
        </SettingsRemoteBoundary>
    );
};
