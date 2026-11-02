import type { AuthRequest, RefreshSessionResponse } from '../../../../contracts/auth';

export type { RefreshSessionResponse } from '../../../../contracts/auth';

export function refreshSession(request: AuthRequest): Promise<RefreshSessionResponse> {
    return request<RefreshSessionResponse>('/auth/refresh', {
        method: 'POST',
    });
}
