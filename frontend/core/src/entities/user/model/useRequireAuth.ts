import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { useAppDispatch, useAppSelector } from '@/app/store';
import { getOwnProfile } from '@/entities/user/api/manageProfile';
import { clearProfile, selectUserProfile, setProfile } from '@/entities/user/store/userStore';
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
    const dispatch = useAppDispatch();
    const profile = useAppSelector(selectUserProfile);
    const [status, setStatus] = useState<AuthStatus>('loading');

    useEffect(() => {
        let isCancelled = false;

        const ensureAuthenticated = async () => {
            const accessToken = await ensureAccessToken();

            if (isCancelled) {
                return;
            }

            if (!accessToken) {
                dispatch(clearProfile());
                navigate('/login', { replace: true });
                return;
            }

            const userId = getUserIdFromAccessToken(accessToken);

            if (!userId) {
                clearAccessToken();
                dispatch(clearProfile());
                navigate('/login', { replace: true });
                return;
            }

            try {
                const ownProfile = await getOwnProfile();
                if (ownProfile.id !== userId) throw new Error('Profile changed');

                if (!isCancelled) {
                    dispatch(setProfile(ownProfile));
                    setStatus('ready');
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
                dispatch(clearProfile());
                navigate('/login', { replace: true });
            }
        };

        ensureAuthenticated();

        return () => {
            isCancelled = true;
        };
    }, [dispatch, navigate]);

    return { status, profile };
}
