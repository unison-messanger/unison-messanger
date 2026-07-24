import { getUserIdFromAccessToken } from './getUserIdFromAccessToken';
import { isOnboardingCompleted } from './profileStorage';

export type AuthenticatedLandingPath = '/' | '/onboarding';

export function getAuthenticatedLandingPath(accessToken: string): AuthenticatedLandingPath {
    const userId = getUserIdFromAccessToken(accessToken);

    if (!userId || !isOnboardingCompleted(userId)) {
        return '/onboarding';
    }

    return '/';
}
