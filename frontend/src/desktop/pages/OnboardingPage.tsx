import { useEffect, useState, type FC } from 'react';
import { useNavigate } from 'react-router';
import { resolveAuthenticatedLandingPath } from '@/entities/user';
import { OnboardingForm } from '../components/onboarding/OnboardingForm';
import { clearAccessToken, ensureAccessToken } from '@/shared/auth';
import { useDocumentTitle } from '@/shared/lib';
import { AuthLoading, UnisonLogo } from '@/shared/ui';
import styles from './OnboardingPage.module.css';

export const OnboardingPage: FC = () => {
    useDocumentTitle('Профиль | Unison');
    const navigate = useNavigate();
    const [isReady, setIsReady] = useState(false);

    useEffect(() => {
        let isCancelled = false;

        const ensureOnboarding = async () => {
            const accessToken = await ensureAccessToken();

            if (isCancelled) {
                return;
            }

            if (!accessToken) {
                navigate('/login', { replace: true });
                return;
            }

            try {
                const landingPath = await resolveAuthenticatedLandingPath();

                if (isCancelled) {
                    return;
                }

                if (landingPath === '/login') {
                    clearAccessToken();
                    navigate('/login', { replace: true });
                    return;
                }

                if (landingPath === '/') {
                    navigate('/', { replace: true });
                    return;
                }

                setIsReady(true);
            } catch {
                if (!isCancelled) {
                    navigate('/login', { replace: true });
                }
            }
        };

        void ensureOnboarding();

        return () => {
            isCancelled = true;
        };
    }, [navigate]);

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
