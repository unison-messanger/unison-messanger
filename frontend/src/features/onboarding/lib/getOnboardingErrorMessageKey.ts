import { isApiError } from '@/shared/api';
import type { TranslationKey } from '@/shared/i18n';

export function getOnboardingErrorMessageKey(error: unknown): TranslationKey {
    if (!isApiError(error)) {
        return 'auth.networkError';
    }

    if (error.statusCode === 409) {
        return 'onboarding.usernameTaken';
    }

    if (error.statusCode === 400) {
        return 'onboarding.invalidProfile';
    }

    return 'onboarding.saveError';
}
