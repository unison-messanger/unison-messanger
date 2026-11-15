import type { AuthLayoutMessages } from '../../../../../../contracts/auth';

type AuthErrorMessageKey = keyof AuthLayoutMessages;

export function getAuthErrorMessageKey(error: unknown, fallback: AuthErrorMessageKey): AuthErrorMessageKey {
    if (
        typeof error !== 'object' ||
        error === null ||
        !('statusCode' in error) ||
        typeof error.statusCode !== 'number'
    ) {
        return 'networkError';
    }

    if (error.statusCode === 401) {
        return 'invalidCode';
    }

    if (error.statusCode === 400) {
        return 'invalidPhone';
    }

    if (error.statusCode === 429) {
        return 'otpRateLimited';
    }

    return fallback;
}
