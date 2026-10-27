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
import { Button, Field, Form, TextArea } from '@/shared/ui';
import { AvatarPicker } from './AvatarPicker';
import styles from './OnboardingForm.module.css';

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

            await createProfile({
                username: trimmedUsername,
                displayName,
                bio: trimmedBio || undefined,
                avatarFile,
            });

            navigate('/', { replace: true });
        } catch (submitError) {
            setError(t(getOnboardingErrorMessageKey(submitError)));
            setIsSubmitting(false);
        }
    };

    return (
        <div className={styles.root}>
            <p className={styles.subtitle}>{t('onboarding.hint')}</p>
            <Form
                className={styles.form}
                onSubmit={() => {
                    void handleSubmit();
                }}
            >
                <div className={styles.layout}>
                    <div className={styles.avatarColumn}>
                        <AvatarPicker
                            value={avatarDataUrl}
                            firstName={firstName}
                            lastName={lastName}
                            gradient={avatarGradient}
                            disabled={isSubmitting}
                            onChange={setAvatarDataUrl}
                        />
                    </div>
                    <div className={styles.fieldsColumn}>
                        <Field
                            label={t('onboarding.firstName')}
                            name="firstName"
                            id="firstName"
                            autoComplete="given-name"
                            autoFocus
                            maxLength={MAX_NAME_LENGTH}
                            value={firstName}
                            onChange={setFirstName}
                        />
                        <Field
                            label={t('onboarding.lastName')}
                            name="lastName"
                            id="lastName"
                            autoComplete="family-name"
                            maxLength={MAX_NAME_LENGTH}
                            value={lastName}
                            onChange={setLastName}
                        />
                        <Field
                            label={t('onboarding.username')}
                            name="username"
                            id="username"
                            autoComplete="username"
                            maxLength={MAX_USERNAME_LENGTH}
                            value={username}
                            onChange={setUsername}
                        />
                        <TextArea
                            label={t('onboarding.bio')}
                            name="bio"
                            id="bio"
                            autoComplete="off"
                            maxLength={MAX_BIO_LENGTH}
                            showCounter
                            value={bio}
                            onChange={setBio}
                        />
                        {error ? <p className={styles.error}>{error}</p> : null}
                    </div>
                </div>
                {isComplete ? (
                    <Button type="submit" variant="primary" fullWidth disabled={isSubmitting}>
                        {t('onboarding.continue')}
                    </Button>
                ) : null}
            </Form>
        </div>
    );
};
