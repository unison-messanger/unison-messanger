import { useState, type FC } from 'react';
import { EditProfileDialog } from '@/features/profile/EditProfileDialog';
import { useOwnProfile } from '@/features/profile/useOwnProfile';
import { useLogout } from '@/features/security/useLogout';
import { useTranslation } from '@/shared/i18n';
import type { UserProfile } from '@/entities/user';
import { DesktopPeerProfile } from '@unison-messanger/ui-kit';

interface ProfilePaneProps {
    profile: UserProfile;
    open: boolean;
    onClose: () => void;
}

export const ProfilePane: FC<ProfilePaneProps> = ({ profile, open, onClose }) => {
    const ownProfile = useOwnProfile();
    const logout = useLogout();
    const { locale, settingsMessages, t } = useTranslation();
    const [logoutPending, setLogoutPending] = useState(false);
    const [logoutFailed, setLogoutFailed] = useState(false);
    const logoutLabel = settingsMessages.logoutOnThisDevice || (locale.startsWith('ru') ? 'Выйти на этом устройстве' : 'Log out on this device');
    const logoutError = settingsMessages.logoutFailed || (locale.startsWith('ru')
        ? 'Не удалось выйти. Проверьте подключение и повторите попытку.'
        : 'Could not log out. Check your connection and try again.');
    const endSession = async () => {
        if (logoutPending) return;
        setLogoutPending(true);
        setLogoutFailed(false);
        try { await logout(); }
        catch { setLogoutFailed(true); }
        finally { setLogoutPending(false); }
    };
    if (!open) return null;
    return (
        <>
            <DesktopPeerProfile {...ownProfile.viewProps} presentation="panel" backButton onClose={onClose}
                onLogout={() => { void endSession(); }} logoutPending={logoutPending}
                logoutLabel={logoutPending ? settingsMessages.loggingOut || t('common.loading') : logoutLabel}
                logoutError={logoutFailed ? logoutError : undefined} />
            {ownProfile.editing ? <EditProfileDialog profile={profile} onClose={ownProfile.closeEditor} /> : null}
        </>
    );
};
