import { useId, useState, type FC } from 'react';
import { useAppDispatch } from '@/app/store';
import { setProfile, type UserProfile } from '@/entities/user';
import { deleteAvatar, updateProfile, uploadAvatar } from '@/entities/user/api/manageProfile';
import { dataUrlToFile } from '@/features/onboarding/lib/dataUrlToFile';
import { fileToAvatarDataUrl } from '@/features/onboarding/lib/fileToAvatarDataUrl';
import { useTranslation } from '@/shared/i18n';
import { AvatarPicker, Button, ChatDialog, ChatDialogChoice, ChatDialogSection, Field, Text, TextArea } from '@unison-messanger/ui-kit';

interface EditProfileDialogProps {
    profile: UserProfile;
    onClose: () => void;
}

const MAX_FILE_BYTES = 32 * 1024 * 1024;

export const EditProfileDialog: FC<EditProfileDialogProps> = ({ profile, onClose }) => {
    const { t } = useTranslation();
    const dispatch = useAppDispatch();
    const fieldId = useId();
    const [displayName, setDisplayName] = useState(profile.displayName);
    const [bio, setBio] = useState(profile.bio);
    const [status, setStatus] = useState(profile.status ?? '');
    const [discoverable, setDiscoverable] = useState(profile.discoverable ?? true);
    const [showStatus, setShowStatus] = useState(profile.showStatus ?? true);
    const [pending, setPending] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const initials = displayName.trim().split(/\s+/u).slice(0, 2).map((part) => Array.from(part)[0]).join('').toUpperCase();
    const avatarId = profile.avatars.find(({ url }) => url === profile.avatar)?.id;

    const apply = async (save: () => Promise<UserProfile>, closeOnSuccess = false) => {
        if (pending) return;
        setPending(true);
        setError(null);
        try {
            const next = await save();
            if (next.id !== profile.id) throw new Error('Profile changed');
            dispatch(setProfile(next));
            if (closeOnSuccess) onClose();
        } catch {
            setError('messenger.profileSaveFailed');
        } finally {
            setPending(false);
        }
    };

    const changeAvatar = (file: File) => {
        if (!file.type.startsWith('image/') || file.size === 0 || file.size > MAX_FILE_BYTES) {
            setError('messenger.profileInvalidAvatar');
            return;
        }
        void apply(async () => uploadAvatar(dataUrlToFile(await fileToAvatarDataUrl(file))));
    };

    const visibility = [
        { value: 'visible', label: t('messenger.profileVisible') },
        { value: 'hidden', label: t('messenger.profileHidden') },
    ];

    return (
        <ChatDialog title={t('messenger.editProfile')} closeLabel={t('common.close')} onClose={() => { if (!pending) onClose(); }}>
            <AvatarPicker value={profile.avatar || null} initials={initials} disabled={pending}
                gradient={{ from: 'var(--button-primary-bg)', to: 'var(--button-primary-hover)' }}
                chooseLabel={t('onboarding.chooseAvatar')} removeLabel={t('onboarding.removeAvatar')}
                onFileSelect={changeAvatar}
                onClear={() => {
                    if (avatarId) void apply(() => deleteAvatar(avatarId));
                    else setError('messenger.profileAvatarRemoveFailed');
                }} />
            <Field id={fieldId} name="display-name" label={t('messenger.profileDisplayName')}
                value={displayName} onChange={setDisplayName} maxLength={64} />
            <Field id={`${fieldId}-status`} name="status" label={t('messenger.profileStatus')}
                value={status} onChange={setStatus} maxLength={80} />
            <TextArea id={`${fieldId}-bio`} name="bio" label={t('onboarding.bio')}
                value={bio} onChange={setBio} maxLength={500} />
            <ChatDialogSection title={t('messenger.profilePrivacy')}>
                <ChatDialogChoice label={t('messenger.profileDiscoverable')} options={visibility}
                    value={discoverable ? 'visible' : 'hidden'} disabled={pending}
                    onChange={(value) => setDiscoverable(value === 'visible')} />
                <ChatDialogChoice label={t('messenger.profileShowStatus')} options={visibility}
                    value={showStatus ? 'visible' : 'hidden'} disabled={pending}
                    onChange={(value) => setShowStatus(value === 'visible')} />
            </ChatDialogSection>
            {error ? <Text role="alert">{t(error)}</Text> : null}
            <Button disabled={pending || !displayName.trim()} onClick={() => {
                void apply(() => updateProfile({
                    displayName: displayName.trim(), bio: bio.trim(), status: status.trim(), discoverable, showStatus,
                }), true);
            }}><Text>{t(pending ? 'common.loading' : 'common.save')}</Text></Button>
        </ChatDialog>
    );
};
