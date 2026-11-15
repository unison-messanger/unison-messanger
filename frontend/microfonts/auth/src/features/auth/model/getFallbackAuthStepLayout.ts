import type { AuthLayoutType, AuthStepLayout } from '../../../../../../contracts/auth';
import { createAuthTranslator, resolveAuthLanguage } from '../../../i18n';

export function getFallbackAuthStepLayout(type: AuthLayoutType, locale: string): AuthStepLayout {
    const t = createAuthTranslator(locale);
    const shared = {
        schemaVersion: 1 as const,
        revision: 'builtin',
        locale: resolveAuthLanguage(locale),
        pageTitle: `${t('auth.login')} | Unison`,
        brand: { title: 'Unison', alt: 'Unison' },
        messages: {
            sendCodeError: t('auth.sendCodeError'),
            invalidCode: t('auth.invalidCode'),
            invalidPhone: t('auth.invalidPhone'),
            networkError: t('auth.networkError'),
            verifyError: t('auth.verifyError'),
            otpRateLimited: t('auth.otpRateLimited'),
        },
    };

    if (type === 'phone') {
        return {
            ...shared,
            type,
            phone: {
                key: 'phone',
                label: t('auth.phone'),
                placeholder: t('auth.phonePlaceholder'),
                hint: t('auth.phoneStepHint'),
                submit: { key: 'sendOtp', label: t('auth.nextStep') },
            },
            countrySelect: {
                key: 'country',
                searchPlaceholder: t('auth.searchCountry'),
                emptyMessage: t('common.nothingFound'),
                openLabel: t('common.openList'),
                closeLabel: t('common.closeList'),
            },
        };
    }

    return {
        ...shared,
        type,
        code: {
            key: 'code',
            label: t('auth.verificationCode'),
            hint: t('auth.codeStepHint'),
            back: { key: 'editPhone', label: t('auth.editPhone') },
            resend: {
                key: 'resendCode',
                label: t('auth.resendCode'),
                countdownLabel: t('auth.resendCodeIn'),
            },
        },
    };
}
