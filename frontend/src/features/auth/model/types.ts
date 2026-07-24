export type AuthStep = 1 | 2;

export interface AuthSessionState {
    step: AuthStep;
    countryCode: string;
    phone: string;
}

export const AUTH_CODE_LENGTH = 6;
