import type { FC } from 'react';
import { getCurrentAvatarUrl, type UserProfile } from '@/entities/user';
import { useTranslation } from '@/shared/i18n';
import { DesktopProfilePane } from '@unison-messanger/ui-kit';

interface ProfilePaneProps {
    profile: UserProfile;
    open: boolean;
    onClose: () => void;
}

export const ProfilePane: FC<ProfilePaneProps> = ({ profile, open, onClose }) => {
    const { t } = useTranslation();
    return <DesktopProfilePane
        displayName={profile.displayName}
        avatarSrc={getCurrentAvatarUrl(profile)}
        usernameLabel={profile.username ? `@${profile.username}` : undefined}
        bio={profile.bio}
        title={t('messenger.profile')}
        closeLabel={t('messenger.closeProfile')}
        open={open}
        onClose={onClose}
    />;
};
