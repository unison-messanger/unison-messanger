export const authTranslationKeys = [
    'common.nothingFound',
    'common.openList',
    'common.closeList',
    'auth.login',
    'auth.loading',
    'auth.nextStep',
    'auth.searchCountry',
    'auth.phone',
    'auth.phonePlaceholder',
    'auth.phoneStepHint',
    'auth.codeStepHint',
    'auth.verificationCode',
    'auth.editPhone',
    'auth.resendCode',
    'auth.resendCodeIn',
    'auth.sendCodeError',
    'auth.invalidCode',
    'auth.invalidPhone',
    'auth.networkError',
    'auth.verifyError',
    'auth.otpRateLimited',
    'auth.logout',
] as const;

export type AuthTranslationKey = (typeof authTranslationKeys)[number];

export function normalizeAuthLocale(locale: string): string {
    return locale.trim().toLowerCase().replace(/_/g, '-');
}
