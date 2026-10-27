import { isApiError } from '@/shared/api';
import type { TranslationKey } from '@/shared/i18n';

export function getAuthErrorMessageKey(error: unknown, fallback: TranslationKey): TranslationKey {
    if (!isApiError(error)) {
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
