import { apiRequest } from '@/shared/api/http';

export interface RefreshSessionResponse {
    accessToken: string;
}

export function refreshSession(): Promise<RefreshSessionResponse> {
    return apiRequest<RefreshSessionResponse>('/auth/refresh', {
        method: 'POST',
    });
}
