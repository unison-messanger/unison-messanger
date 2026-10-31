import type { AuthRequest, VerifyOtpParams, VerifyOtpResponse } from '../../../../contracts/auth';

export type { VerifyOtpParams, VerifyOtpResponse } from '../../../../contracts/auth';

export function verifyOtp(request: AuthRequest, params: VerifyOtpParams): Promise<VerifyOtpResponse> {
    return request<VerifyOtpResponse>('/auth/otp/verify', {
        method: 'POST',
        body: params,
    });
}
