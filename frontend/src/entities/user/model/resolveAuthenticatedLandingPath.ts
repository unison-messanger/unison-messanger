import { isApiError } from '@/shared/api';
import { getMe } from '../api';

export type AuthenticatedLandingPath = '/' | '/onboarding' | '/login';

export async function resolveAuthenticatedLandingPath(): Promise<AuthenticatedLandingPath> {
    try {
        await getMe();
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
