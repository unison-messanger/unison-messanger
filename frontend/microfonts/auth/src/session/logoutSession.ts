import type { LogoutResponse } from '../api/logout';
import { clearAccessToken } from './accessToken';

export async function logoutSession(logout: () => Promise<LogoutResponse>): Promise<void> {
    try {
        await logout();
    } catch {
        // Clear local session even if the network request fails.
    }

    clearAccessToken();
}
