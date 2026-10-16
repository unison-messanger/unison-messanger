import { useEffect, useState, type FC } from 'react';
import { useNavigate } from 'react-router';
import { resolveAuthenticatedLandingPath } from '@/entities/user';
import { LoginForm } from '../components/auth/LoginForm';
import { clearAccessToken, ensureAccessToken } from '@/shared/auth';
import { useDocumentTitle } from '@/shared/lib';
import { AuthLoading, UnisonLogo } from '@/shared/ui';
import styles from './LoginPage.module.css';

export const LoginPage: FC = () => {
    useDocumentTitle('Вход | Unison');
    const navigate = useNavigate();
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
            <LoginForm />
        </div>
    );
}
