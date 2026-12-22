import { lazy, type FC } from 'react';
import { useNavigate } from 'react-router';
import { SettingsRemoteBoundary } from '@/app/layouts/SettingsRemoteBoundary';
import { useNotificationSettings } from '@/features/notifications/useNotificationSettings';
import { securitySettingsActions } from '@/features/security/securitySettingsActions';
import { useLogout } from '@/features/security/useLogout';
import { MobilePeerProfile } from '@unison-messanger/ui-kit';
import { useOwnProfile } from '@/features/profile/useOwnProfile';
import { EditProfileDialog } from '@/features/profile/EditProfileDialog';
import { useAppearance } from '@/features/settings/useAppearance';
import { useTranslation } from '@/shared/i18n';

const RemoteSettingsPage = lazy(async () => {
    const remote = await import('settings/mobile');
    if (remote.SETTINGS_CONTRACT_VERSION !== 2) throw new Error('Unsupported settings remote contract');
    return { default: remote.MobileSettingsPage };
});

export const SettingsPage: FC = () => {
    const { locale, localeOptions, settingsMessages, setLocale } = useTranslation();
    const navigate = useNavigate();
    const notifications = useNotificationSettings();
    const onLogout = useLogout();
    const ownProfile = useOwnProfile();
    const appearance = useAppearance();

    return (
        <>
            <SettingsRemoteBoundary>
                <RemoteSettingsPage
                    profile={ownProfile.summary}
                    onOpenProfile={ownProfile.open}
                    onEditProfile={ownProfile.edit}
                    appearance={appearance}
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
            {ownProfile.opened && ownProfile.profile ? <MobilePeerProfile {...ownProfile.viewProps} /> : null}
            {ownProfile.editing && ownProfile.profile ? <EditProfileDialog profile={ownProfile.profile} onClose={ownProfile.closeEditor} /> : null}
        </>
    );
};
