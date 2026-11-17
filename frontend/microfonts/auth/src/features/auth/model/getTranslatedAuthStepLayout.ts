import type { AuthLayoutType, AuthStepLayout, AuthTranslations } from '../../../../../../contracts/auth';
import type { AuthTranslationKey } from '../../../i18n';

export function getTranslatedAuthStepLayout(
    type: AuthLayoutType,
    { locale, messages }: AuthTranslations,
    published?: AuthStepLayout | null,
): AuthStepLayout {
    const current = published?.type === type ? published : undefined;
    const brand = current?.brand ?? { title: 'Unison', alt: 'Unison' };
    const t = (key: AuthTranslationKey) => messages[key];
    const shared = {
        schemaVersion: 1 as const,
        revision: 'tanker',
        ...current,
        locale,
        pageTitle: `${t('auth.login')} | ${brand.title}`,
        brand,
        messages: {
            ...current?.messages,
            sendCodeError: t('auth.sendCodeError'),
            invalidCode: t('auth.invalidCode'),
            invalidPhone: t('auth.invalidPhone'),
            networkError: t('auth.networkError'),
            verifyError: t('auth.verifyError'),
            otpRateLimited: t('auth.otpRateLimited'),
        },
    };

    if (type === 'phone') {
        const phone = current?.type === 'phone' ? current.phone : undefined;
        const countrySelect = current?.type === 'phone' ? current.countrySelect : undefined;

        return {
            ...shared,
            type,
            phone: {
                key: 'phone',
                ...phone,
                label: t('auth.phone'),
                placeholder: t('auth.phonePlaceholder'),
                hint: t('auth.phoneStepHint'),
                submit: { key: 'sendOtp', ...phone?.submit, label: t('auth.nextStep') },
            },
            countrySelect: {
                key: 'country',
                ...countrySelect,
                searchPlaceholder: t('auth.searchCountry'),
                emptyMessage: t('common.nothingFound'),
                openLabel: t('common.openList'),
                closeLabel: t('common.closeList'),
            },
        };
    }

    const code = current?.type === 'otp' ? current.code : undefined;

    return {
        ...shared,
        type,
        code: {
            key: 'code',
            ...code,
            label: t('auth.verificationCode'),
            hint: t('auth.codeStepHint'),
            back: { key: 'editPhone', ...code?.back, label: t('auth.editPhone') },
            resend: {
                key: 'resendCode',
                ...code?.resend,
                label: t('auth.resendCode'),
                countdownLabel: t('auth.resendCodeIn'),
            },
        },
    };
}
