import { isApiError } from '@/shared/api';
import { getAccessToken } from '@/shared/auth';
import { getUser } from '../api';
import { getUserIdFromAccessToken } from './getUserIdFromAccessToken';

export type AuthenticatedLandingPath = '/' | '/onboarding' | '/login';

export async function resolveAuthenticatedLandingPath(): Promise<AuthenticatedLandingPath> {
    const accessToken = getAccessToken();
    const userId = accessToken ? getUserIdFromAccessToken(accessToken) : null;

    if (!userId) {
        return '/login';
    }

    try {
        await getUser(userId);
        return '/';
    } catch (error) {
        if (isApiError(error)) {
            if (error.statusCode === 404) {
                return '/onboarding';
            }

            if (error.statusCode === 401) {
                return '/login';
            }
        }

        throw error;
    }
}
