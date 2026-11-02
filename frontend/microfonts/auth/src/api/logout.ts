import type { AuthRequest, LogoutResponse } from '../../../../contracts/auth';

export type { LogoutResponse } from '../../../../contracts/auth';

export function logout(request: AuthRequest): Promise<LogoutResponse> {
    return request<LogoutResponse>('/auth/logout', {
        method: 'POST',
    });
}
