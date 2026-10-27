import { apiRequest } from '@/shared/api/http';

export interface LogoutResponse {
    ok: boolean;
}

export function logout(): Promise<LogoutResponse> {
    return apiRequest<LogoutResponse>('/auth/logout', {
        method: 'POST',
    });
}
