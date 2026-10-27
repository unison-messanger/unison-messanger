import { apiRequest } from '@/shared/api/http';

export interface VerifyOtpParams {
    phone: string;
    code: string;
}

export interface VerifyOtpResponse {
    accessToken: string;
}

export function verifyOtp(params: VerifyOtpParams): Promise<VerifyOtpResponse> {
    return apiRequest<VerifyOtpResponse>('/auth/otp/verify', {
        method: 'POST',
        body: params,
    });
}
