'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { getMe } from '@/entities/user';
import { isApiError } from '@/shared/api';
import { clearAccessToken, ensureAccessToken, logoutSession } from '@/shared/auth';
import { useTranslation } from '@/shared/i18n';
import { Button, UnisonLogo } from '@/shared/ui';
import styles from './page.module.css';

function getGreetingName(displayName: string): string {
    return displayName.trim().split(/\s+/)[0] ?? '';
}

export default function HomePage() {
    const { t } = useTranslation();
    const router = useRouter();
    const [isReady, setIsReady] = useState(false);
    const [greetingName, setGreetingName] = useState('');
    const [isLoggingOut, setIsLoggingOut] = useState(false);

    useEffect(() => {
        let isCancelled = false;

        const ensureHome = async () => {
            const accessToken = await ensureAccessToken();

            if (isCancelled) {
                return;
            }

            if (!accessToken) {
                router.replace('/login');
                return;
            }

            try {
                const profile = await getMe();

                if (!isCancelled) {
                    setGreetingName(getGreetingName(profile.displayName));
                    setIsReady(true);
                }
            } catch (error) {
                if (isCancelled) {
                    return;
                }

                if (isApiError(error) && error.statusCode === 404) {
                    router.replace('/onboarding');
                    return;
                }

                clearAccessToken();
                router.replace('/login');
            }
        };

        ensureHome();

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
            <p className={styles.subtitle}>
                {greetingName ? `Привет, ${greetingName}` : 'Вы вошли в аккаунт'}
            </p>
            <Button
                type="button"
                variant="secondary"
                fullWidth
                disabled={isLoggingOut}
                onClick={handleLogout}
            >
                {t('auth.logout')}
            </Button>
        </div>
    );
}
