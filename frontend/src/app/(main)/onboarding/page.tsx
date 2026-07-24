'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { getAuthenticatedLandingPath } from '@/entities/user';
import { OnboardingForm } from '@/features/onboarding';
import { ensureAccessToken, logoutSession } from '@/shared/auth';
import { useTranslation } from '@/shared/i18n';
import { Button, UnisonLogo } from '@/shared/ui';
import styles from './page.module.css';

export default function OnboardingPage() {
    const { t } = useTranslation();
    const router = useRouter();
    const [isReady, setIsReady] = useState(false);
    const [isLoggingOut, setIsLoggingOut] = useState(false);

    useEffect(() => {
        let isCancelled = false;

        const ensureOnboarding = async () => {
            const accessToken = await ensureAccessToken();

            if (isCancelled) {
                return;
            }

            if (!accessToken) {
                router.replace('/login');
                return;
            }

            if (getAuthenticatedLandingPath(accessToken) === '/') {
                router.replace('/');
                return;
            }

            setIsReady(true);
        };

        ensureOnboarding();

        return () => {
            isCancelled = true;
        };
    }, [router]);

    const handleLogout = async () => {
        if (isLoggingOut) {
            return;
        }

        setIsLoggingOut(true);

        try {
            await logoutSession();
            router.replace('/login');
        } finally {
            setIsLoggingOut(false);
        }
    };

    if (!isReady) {
        return null;
    }

    return (
        <div className={styles.page}>
            <div className={styles.brand}>
                <UnisonLogo size={72} />
                <h1 className={styles.title}>Unison</h1>
            </div>
            <OnboardingForm />
            <Button
                type="button"
                variant="link"
                className={styles.logout}
                disabled={isLoggingOut}
                onClick={handleLogout}
            >
                {t('auth.logout')}
            </Button>
        </div>
    );
}
