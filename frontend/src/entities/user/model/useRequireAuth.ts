import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { getUser } from '@/entities/user/api';
import { getUserIdFromAccessToken } from '@/entities/user/model/getUserIdFromAccessToken';
import type { UserProfile } from '@/entities/user/model/types';
import { isApiError } from '@/shared/api';
import { clearAccessToken, ensureAccessToken } from '@/shared/auth';

type AuthStatus = 'loading' | 'ready';

interface RequireAuthState {
    status: AuthStatus;
    profile: UserProfile | null;
}

export function useRequireAuth(): RequireAuthState {
    const navigate = useNavigate();
    const [state, setState] = useState<RequireAuthState>({
        status: 'loading',
        profile: null,
    });

    useEffect(() => {
        let isCancelled = false;

        const ensureAuthenticated = async () => {
            const accessToken = await ensureAccessToken();

            if (isCancelled) {
                return;
            }

            if (!accessToken) {
                navigate('/login', { replace: true });
                return;
            }

            const userId = getUserIdFromAccessToken(accessToken);

            if (!userId) {
                clearAccessToken();
                navigate('/login', { replace: true });
                return;
            }

            try {
                const profile = await getUser(userId);

                if (!isCancelled) {
                    setState({ status: 'ready', profile });
                }
            } catch (error) {
                if (isCancelled) {
                    return;
                }

                if (isApiError(error) && error.statusCode === 404) {
                    navigate('/onboarding', { replace: true });
                    return;
                }

                clearAccessToken();
                navigate('/login', { replace: true });
            }
        };

        ensureAuthenticated();

        return () => {
            isCancelled = true;
        };
    }, [navigate]);

    return state;
}
