import type { FC, ReactNode } from 'react';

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

export interface VerifyOtpParams {
    phone: string;
    code: string;
}

export interface VerifyOtpResponse {
    accessToken: string;
}

export interface RefreshSessionResponse {
    accessToken: string;
}

export interface LogoutResponse {
    ok: boolean;
}

export interface AuthClient {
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
