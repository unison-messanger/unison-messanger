import type { FC, ReactNode } from 'react';
import type { Translations } from './tanker';

export interface AuthRequestOptions extends Omit<RequestInit, 'body'> {
    body?: unknown;
    timeoutMs?: number;
}

export type AuthRequest = <T>(path: string, options?: AuthRequestOptions) => Promise<T>;

export type AuthenticatedLandingPath = '/' | '/onboarding' | '/login';

export interface SendOtpParams {
    region: string;
    phone: string;
}

export interface SendOtpResponse {
    ok: boolean;
}

export type VerifyOtpParams =
    | { phone: string; code: string }
    | { challenge: string; secondFactorCode: string };

export type VerifyOtpResponse =
    | { accessToken: string; secondFactorChallenge?: never }
    | { secondFactorChallenge: string; accessToken?: never };

export interface RefreshSessionResponse {
    accessToken: string;
}

export interface LogoutResponse {
    ok: boolean;
}

export type AuthLayoutType = 'phone' | 'otp';

export interface AuthLayoutBrand {
    title: string;
    alt: string;
    image?: { light: string; dark: string };
}

export interface AuthLayoutMessages {
    sendCodeError: string;
    invalidCode: string;
    invalidPhone: string;
    networkError: string;
    verifyError: string;
    otpRateLimited: string;
}

interface AuthStepLayoutBase {
    schemaVersion: 1;
    revision: string;
    locale: string;
    pageTitle: string;
    brand: AuthLayoutBrand;
    messages: AuthLayoutMessages;
}

export interface AuthPhoneStepLayout extends AuthStepLayoutBase {
    type: 'phone';
    phone: {
        key: 'phone';
        label: string;
        placeholder: string;
        hint: string;
        submit: { key: 'sendOtp'; label: string };
    };
    countrySelect: {
        key: 'country';
        searchPlaceholder: string;
        emptyMessage: string;
        openLabel: string;
        closeLabel: string;
    };
}

export interface AuthOtpStepLayout extends AuthStepLayoutBase {
    type: 'otp';
    code: {
        key: 'code';
        label: string;
        hint: string;
        back: { key: 'editPhone'; label: string };
        resend: { key: 'resendCode'; label: string; countdownLabel: string };
    };
}

export type AuthStepLayout = AuthPhoneStepLayout | AuthOtpStepLayout;

export interface GetAuthStepLayoutParams {
    type: AuthLayoutType;
    locale: string;
    signal?: AbortSignal;
}

export interface AuthTranslations {
    locale: string;
    messages: Translations;
}

export interface AuthClient {
    getStepLayout?: (params: GetAuthStepLayoutParams) => Promise<AuthStepLayout>;
    getTranslations?: (locale: string, signal?: AbortSignal) => Promise<AuthTranslations>;
    sendOtp: (params: SendOtpParams) => Promise<SendOtpResponse>;
    verifyOtp: (params: VerifyOtpParams) => Promise<VerifyOtpResponse>;
    refreshSession: () => Promise<RefreshSessionResponse>;
    logout: () => Promise<LogoutResponse>;
    ensureAccessToken: () => Promise<string | null>;
    logoutSession: () => Promise<void>;
}

export interface AuthRuntime {
    client: AuthClient;
    locale: string;
    resolveAuthenticatedLandingPath: () => Promise<AuthenticatedLandingPath>;
    resolveAssetUrl?: (key: string) => string;
}

export interface AuthProviderProps {
    value: AuthRuntime;
    children: ReactNode;
}

/** Version 1 stays compatible with hosts built against this contract. */
export interface AuthClientModule {
    AUTH_CONTRACT_VERSION: 1;
    createAuthClient: (request: AuthRequest) => AuthClient;
    clearAccessToken: () => void;
    getAccessToken: () => string | null;
    getAccessTokenServerSnapshot: () => string | null;
    getAccessTokenSnapshot: () => string | null;
    setAccessToken: (token: string) => void;
    subscribeAccessToken: (listener: () => void) => () => void;
}

export interface AuthRuntimeModule {
    AuthProvider: FC<AuthProviderProps>;
}
