import { useState, type FC } from 'react';
import { useNavigate } from 'react-router';
import { createProfile } from '@/entities/user';
import {
    createLetterAvatarDataUrl,
    createRandomAvatarGradient,
} from '@/features/onboarding/lib/createLetterAvatarDataUrl';
import { dataUrlToFile } from '@/features/onboarding/lib/dataUrlToFile';
import { getOnboardingErrorMessageKey } from '@/features/onboarding/lib/getOnboardingErrorMessageKey';
import { useTranslation } from '@/shared/i18n';
import { ChatDialog, DesktopOnboardingFormView, Text } from '@unison-messanger/ui-kit';
import { AvatarPicker } from './AvatarPicker';

const MIN_USERNAME_LENGTH = 3;
const MAX_USERNAME_LENGTH = 32;
const MAX_NAME_LENGTH = 32;
const MAX_BIO_LENGTH = 50;

function buildDisplayName(firstName: string, lastName: string): string {
    return [firstName, lastName].filter(Boolean).join(' ').trim();
}

export const OnboardingForm: FC = () => {
    const { t } = useTranslation();
    const navigate = useNavigate();

    const [firstName, setFirstName] = useState('');
    const [lastName, setLastName] = useState('');
    const [username, setUsername] = useState('');
    const [bio, setBio] = useState('');
    const [avatarDataUrl, setAvatarDataUrl] = useState<string | null>(null);
    const [avatarGradient] = useState(createRandomAvatarGradient);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [avatarUploadFailed, setAvatarUploadFailed] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const trimmedFirstName = firstName.trim();
    const trimmedUsername = username.trim();
    const isComplete =
        trimmedFirstName.length > 0 && trimmedUsername.length >= MIN_USERNAME_LENGTH;

    const handleSubmit = async () => {
        if (!isComplete || isSubmitting) {
            return;
        }

        setIsSubmitting(true);
        setError(null);

        try {
            const trimmedLastName = lastName.trim();
            const displayName = buildDisplayName(trimmedFirstName, trimmedLastName);
            const resolvedAvatarDataUrl =
                avatarDataUrl ??
                createLetterAvatarDataUrl(trimmedFirstName, trimmedLastName, avatarGradient);
            const avatarFile = dataUrlToFile(resolvedAvatarDataUrl, 'avatar');
            const trimmedBio = bio.trim();

            const profile = await createProfile({
                username: trimmedUsername,
                displayName,
                bio: trimmedBio || undefined,
                avatarFile,
            });

            if (profile.avatarUploadFailed) {
                setAvatarUploadFailed(true);
                return;
            }
            navigate('/', { replace: true });
        } catch (submitError) {
            setError(t(getOnboardingErrorMessageKey(submitError)));
            setIsSubmitting(false);
        }
    };

    if (avatarUploadFailed) {
        return (
            <ChatDialog title={t('onboarding.pageTitle')} closeLabel={t('onboarding.continue')}
                onClose={() => navigate('/', { replace: true })}>
                <Text role="status">{t('onboarding.avatarUploadFailed')}</Text>
            </ChatDialog>
        );
    }

    return (
        <DesktopOnboardingFormView
            hint={t('onboarding.hint')}
            labels={{
                firstName: t('onboarding.firstName'),
                lastName: t('onboarding.lastName'),
                username: t('onboarding.username'),
                bio: t('onboarding.bio'),
                submit: t('onboarding.continue'),
            }}
            avatarPicker={(
                <AvatarPicker
                    value={avatarDataUrl}
                    firstName={firstName}
                    lastName={lastName}
                    gradient={avatarGradient}
                    disabled={isSubmitting}
                    onChange={setAvatarDataUrl}
                    onError={setError}
                />
            )}
            firstName={firstName}
            lastName={lastName}
            username={username}
            bio={bio}
            maxNameLength={MAX_NAME_LENGTH}
            maxUsernameLength={MAX_USERNAME_LENGTH}
            maxBioLength={MAX_BIO_LENGTH}
            isComplete={isComplete}
            isSubmitting={isSubmitting}
            error={error}
            onFirstNameChange={setFirstName}
            onLastNameChange={setLastName}
            onUsernameChange={setUsername}
            onBioChange={setBio}
            onSubmit={() => { void handleSubmit(); }}
        />
    );
};
