import type {
    AuthRequest,
    AuthStepLayout,
    GetAuthStepLayoutParams,
} from '../../../../contracts/auth';

function hasText(...values: unknown[]): boolean {
    return values.every((value) => typeof value === 'string' && value.trim().length > 0);
}

export async function getAuthStepLayout(
    request: AuthRequest,
    { type, locale, signal }: GetAuthStepLayoutParams,
): Promise<AuthStepLayout> {
    const query = new URLSearchParams({ type, locale, schemaVersion: '1' });
    const layout = await request<AuthStepLayout>(`/bdui/layout/auth-step?${query}`, {
        method: 'GET',
        signal,
    });

    if (layout?.type !== type || layout.schemaVersion !== 1 ||
        (layout.locale !== 'ru' && layout.locale !== 'en')) {
        throw new Error('Unexpected auth step layout');
    }

    const { brand, messages } = layout;
    if (!hasText(
        layout.revision, layout.pageTitle, brand?.title, brand?.alt,
        brand?.image?.light, brand?.image?.dark, messages?.sendCodeError,
        messages?.invalidCode, messages?.invalidPhone, messages?.networkError,
        messages?.verifyError, messages?.otpRateLimited,
    )) {
        throw new Error('Incomplete auth step layout');
    }

    if (layout.type === 'phone') {
        const { phone, countrySelect } = layout;
        if (phone?.key === 'phone' && phone.submit?.key === 'sendOtp' &&
            countrySelect?.key === 'country' && hasText(
                phone.label, phone.placeholder, phone.hint, phone.submit.label,
                countrySelect.searchPlaceholder, countrySelect.emptyMessage,
                countrySelect.openLabel, countrySelect.closeLabel,
            )) {
            return layout;
        }
    } else {
        const { code } = layout;
        if (code?.key === 'code' && code.back?.key === 'editPhone' &&
            code.resend?.key === 'resendCode' && hasText(
                code.label, code.hint, code.back.label, code.resend.label, code.resend.countdownLabel,
            ) && code.resend.countdownLabel.includes('{seconds}')) {
            return layout;
        }
    }

    throw new Error('Incomplete auth step layout');
}
