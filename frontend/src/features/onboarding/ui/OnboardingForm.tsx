'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
    getUserIdFromAccessToken,
    getUserProfile,
    saveUserProfile,
} from '@/entities/user';
import { getAccessToken } from '@/shared/auth';
import { useTranslation } from '@/shared/i18n';
import { Form, Input } from '@/shared/ui';
import { AvatarPicker } from './AvatarPicker';
import styles from './OnboardingForm.module.css';

export const OnboardingForm = () => {
    const { t } = useTranslation();
    const router = useRouter();
    const accessToken = getAccessToken();
    const userId = accessToken ? getUserIdFromAccessToken(accessToken) : null;
    const initialProfile = userId ? getUserProfile(userId) : null;

    const [firstName, setFirstName] = useState(initialProfile?.firstName ?? '');
    const [lastName, setLastName] = useState(initialProfile?.lastName ?? '');
    const [avatarDataUrl, setAvatarDataUrl] = useState<string | null>(
        initialProfile?.avatarDataUrl ?? null,
    );
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const isComplete =
        firstName.trim().length > 0 && lastName.trim().length > 0 && Boolean(avatarDataUrl);

    const handleSubmit = () => {
        if (!isComplete || isSubmitting) {
            return;
        }

        if (!userId) {
            setError(t('onboarding.saveError'));
            return;
        }

        setIsSubmitting(true);
        setError(null);

        try {
            saveUserProfile(userId, {
                firstName: firstName.trim(),
                lastName: lastName.trim(),
                avatarDataUrl,
                completedAt: new Date().toISOString(),
            });
            router.replace('/');
        } catch {
            setError(t('onboarding.saveError'));
            setIsSubmitting(false);
        }
    };

    return (
        <div className={styles.root}>
            <p className={styles.subtitle}>{t('onboarding.hint')}</p>
            <Form
                className={styles.fields}
                onSubmit={handleSubmit}
                submitLabel={t('onboarding.continue')}
                showSubmit={isComplete}
                submitDisabled={isSubmitting}
            >
                <AvatarPicker
                    value={avatarDataUrl}
                    disabled={isSubmitting}
                    onChange={setAvatarDataUrl}
                />
                <Input
                    label={t('onboarding.firstName')}
                    name="firstName"
                    id="firstName"
                    autoComplete="given-name"
                    autoFocus
                    value={firstName}
                    onChange={setFirstName}
                />
                <Input
                    label={t('onboarding.lastName')}
                    name="lastName"
                    id="lastName"
                    autoComplete="family-name"
                    value={lastName}
                    onChange={setLastName}
                />
                {error ? <p className={styles.error}>{error}</p> : null}
            </Form>
        </div>
    );
};
