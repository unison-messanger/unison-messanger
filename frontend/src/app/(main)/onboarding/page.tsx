'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { resolveAuthenticatedLandingPath } from '@/entities/user';
import { OnboardingForm } from '@/features/onboarding';
import { clearAccessToken, ensureAccessToken } from '@/shared/auth';
import { AuthLoading, UnisonLogo } from '@/shared/ui';
import styles from './page.module.css';

export default function OnboardingPage() {
    const router = useRouter();
    const [isReady, setIsReady] = useState(false);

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

            try {
                const landingPath = await resolveAuthenticatedLandingPath();

                if (isCancelled) {
                    return;
                }

                if (landingPath === '/login') {
                    clearAccessToken();
                    router.replace('/login');
                    return;
                }

                if (landingPath === '/') {
                    router.replace('/');
                    return;
                }

                setIsReady(true);
            } catch {
                if (!isCancelled) {
                    router.replace('/login');
                }
            }
        };

        ensureOnboarding();

        return () => {
            isCancelled = true;
        };
    }, [router]);

    if (!isReady) {
        return <AuthLoading />;
    }

    return (
        <div className={styles.page}>
            <div className={styles.brand}>
                <UnisonLogo size={72} />
                <h1 className={styles.title}>Unison</h1>
            </div>
            <OnboardingForm />
        </div>
    );
}
