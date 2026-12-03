import { useState, type FC } from 'react';
import { EditProfileDialog } from '@/features/profile/EditProfileDialog';
import type { UserProfile } from '@/entities/user';
import { useTranslation } from '@/shared/i18n';
import { DesktopProfilePane } from '@unison-messanger/ui-kit';

interface ProfilePaneProps {
    profile: UserProfile;
    open: boolean;
    onClose: () => void;
}

export const ProfilePane: FC<ProfilePaneProps> = ({ profile, open, onClose }) => {
    const { t } = useTranslation();
    const [isEditing, setEditing] = useState(false);
    return (
        <>
            <DesktopProfilePane
                displayName={profile.displayName}
                avatarSrc={profile.avatar}
                usernameLabel={profile.username ? `@${profile.username}` : undefined}
                bio={profile.bio}
                status={profile.status}
                editLabel={t('messenger.editProfile')}
                onEdit={() => setEditing(true)}
                title={t('messenger.profile')}
                closeLabel={t('messenger.closeProfile')}
                open={open}
                onClose={onClose}
            />
            {open && isEditing ? <EditProfileDialog profile={profile} onClose={() => setEditing(false)} /> : null}
        </>
    );
};
