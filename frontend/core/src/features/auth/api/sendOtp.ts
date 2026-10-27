import { apiRequest } from '@/shared/api/http';

export interface SendOtpParams {
    region: string;
    phone: string;
}

export interface SendOtpResponse {
    ok: boolean;
}

export function sendOtp(params: SendOtpParams): Promise<SendOtpResponse> {
    return apiRequest<SendOtpResponse>('/auth/otp/send', {
        method: 'POST',
        body: params,
    });
}
