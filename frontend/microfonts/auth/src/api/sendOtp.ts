import type { AuthRequest, SendOtpParams, SendOtpResponse } from '../../../../contracts/auth';

export type { SendOtpParams, SendOtpResponse } from '../../../../contracts/auth';

export function sendOtp(request: AuthRequest, params: SendOtpParams): Promise<SendOtpResponse> {
    return request<SendOtpResponse>('/auth/otp/send', {
        method: 'POST',
        body: params,
    });
}
