export type AuthStep = 1 | 2;

export interface AuthSessionState {
    step: AuthStep;
    countryCode: string;
    phone: string;
    resendAvailableAt?: number;
}

export const AUTH_CODE_LENGTH = 6;
export const OTP_RESEND_COOLDOWN_MS = 60_000;
