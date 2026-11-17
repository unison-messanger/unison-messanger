import { getAuthStepLayout } from './api/getAuthStepLayout';
import { getAuthTranslations } from './api/getAuthTranslations';
import { logout } from './api/logout';
import { refreshSession } from './api/refreshSession';
import { sendOtp, type SendOtpParams } from './api/sendOtp';
import { verifyOtp, type VerifyOtpParams } from './api/verifyOtp';
import { ensureAccessToken } from './session/ensureAccessToken';
import { logoutSession } from './session/logoutSession';
import type { AuthRequest } from './types';
import type { AuthClient, GetAuthStepLayoutParams } from '../../../contracts/auth';

export const AUTH_CONTRACT_VERSION = 1;

export function createAuthClient(request: AuthRequest) {
    const refresh = () => refreshSession(request);
    const endSession = () => logout(request);

    return {
        getStepLayout: (params: GetAuthStepLayoutParams) => getAuthStepLayout(request, params),
        getTranslations: (locale: string, signal?: AbortSignal) => getAuthTranslations(request, locale, signal),
        sendOtp: (params: SendOtpParams) => sendOtp(request, params),
        verifyOtp: (params: VerifyOtpParams) => verifyOtp(request, params),
        refreshSession: refresh,
        logout: endSession,
        ensureAccessToken: () => ensureAccessToken(refresh),
        logoutSession: () => logoutSession(endSession),
    } satisfies AuthClient;
}

export type { AuthClient } from '../../../contracts/auth';
export type { AuthRequest, AuthRequestOptions } from './types';
export type { SendOtpParams, SendOtpResponse } from './api/sendOtp';
export type { VerifyOtpParams, VerifyOtpResponse } from './api/verifyOtp';
export type { LogoutResponse } from './api/logout';
export type { RefreshSessionResponse } from './api/refreshSession';
export {
    clearAccessToken,
    getAccessToken,
    getAccessTokenServerSnapshot,
    getAccessTokenSnapshot,
    setAccessToken,
    subscribeAccessToken,
} from './session/accessToken';
