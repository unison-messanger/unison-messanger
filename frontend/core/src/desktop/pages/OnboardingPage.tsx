import { useEffect, useState, type FC } from 'react';
import { useNavigate } from 'react-router';
import { resolveAuthenticatedLandingPath } from '@/entities/user';
import { OnboardingForm } from '../components/onboarding/OnboardingForm';
import { clearAccessToken, ensureAccessToken } from '@/shared/auth';
import { useDocumentTitle } from '@/shared/lib';
import { useTranslation } from '@/shared/i18n';
import { AuthLoading, DesktopAuthPageContent } from '@unison-messanger/ui-kit';

export const OnboardingPage: FC = () => {
    const { t } = useTranslation();
    useDocumentTitle(t('onboarding.pageTitle'));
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
        return <AuthLoading label={t('common.loading')} />;
    }

    return (
        <DesktopAuthPageContent>
            <OnboardingForm />
        </DesktopAuthPageContent>
    );
}
