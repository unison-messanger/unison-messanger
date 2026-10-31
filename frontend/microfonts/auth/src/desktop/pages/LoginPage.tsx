import { useEffect, useState, type FC } from 'react';
import { useNavigate } from 'react-router';
import { LoginForm } from '../components/auth/LoginForm';
import { clearAccessToken } from '../../session/accessToken';
import { useAuthRuntime } from '../../runtime';
import { AuthLoading, DesktopAuthPageContent } from '@unison-messanger/ui-kit';

export const LoginPage: FC = () => {
    const { client, t, resolveAuthenticatedLandingPath } = useAuthRuntime();

    useEffect(() => {
        document.title = `${t('auth.login')} | Unison`;
    }, [t]);
    const navigate = useNavigate();
    const [isReady, setIsReady] = useState(false);

    useEffect(() => {
        let isCancelled = false;

        const ensureGuest = async () => {
            const accessToken = await client.ensureAccessToken();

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

                navigate(landingPath, { replace: true });
            } catch {
                if (!isCancelled) {
                    setIsReady(true);
                }
            }
        };

        void ensureGuest();

        return () => {
            isCancelled = true;
        };
    }, [client, navigate, resolveAuthenticatedLandingPath]);

    if (!isReady) {
        return <AuthLoading />;
    }

    return (
        <DesktopAuthPageContent>
            <LoginForm />
        </DesktopAuthPageContent>
    );
};
