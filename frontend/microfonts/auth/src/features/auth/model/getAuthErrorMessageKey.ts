import type { AuthTranslationKey } from '../../../types';

export function getAuthErrorMessageKey(error: unknown, fallback: AuthTranslationKey): AuthTranslationKey {
    if (
        typeof error !== 'object' ||
        error === null ||
        !('statusCode' in error) ||
        typeof error.statusCode !== 'number'
    ) {
        return 'auth.networkError';
    }

    if (error.statusCode === 401) {
        return 'auth.invalidCode';
    }

    if (error.statusCode === 400) {
        return 'auth.invalidPhone';
    }

    if (error.statusCode === 429) {
        return 'auth.otpRateLimited';
    }

    return fallback;
}
