'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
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
    const router = useRouter();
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
                router.replace('/login');
                return;
            }

            const userId = getUserIdFromAccessToken(accessToken);

            if (!userId) {
                clearAccessToken();
                router.replace('/login');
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
                    router.replace('/onboarding');
                    return;
                }

                clearAccessToken();
                router.replace('/login');
            }
        };

        ensureAuthenticated();

        return () => {
            isCancelled = true;
        };
    }, [router]);

    return state;
}
