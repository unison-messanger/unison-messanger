'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { resolveAuthenticatedLandingPath } from '@/entities/user';
import { LoginForm } from '@/features/auth/ui/LoginForm';
import { clearAccessToken, ensureAccessToken } from '@/shared/auth';
import { AuthLoading, UnisonLogo } from '@/shared/ui';
import styles from './page.module.css';

export default function LoginPage() {
    const router = useRouter();
    const [isReady, setIsReady] = useState(false);

    useEffect(() => {
        let isCancelled = false;

        const ensureGuest = async () => {
            const accessToken = await ensureAccessToken();

            if (isCancelled) {
                return;
            }

            if (!accessToken) {
                setIsReady(true);
                return;
            }

            try {
                const landingPath = await resolveAuthenticatedLandingPath();

                if (isCancelled) {
                    return;
                }

                if (landingPath === '/login') {
                    clearAccessToken();
                    setIsReady(true);
                    return;
                }

                router.replace(landingPath);
            } catch {
                if (!isCancelled) {
                    setIsReady(true);
                }
            }
        };

        ensureGuest();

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
            <LoginForm />
        </div>
    );
}
