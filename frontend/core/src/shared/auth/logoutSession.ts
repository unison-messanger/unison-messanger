import { logout } from '@/shared/api';
import { clearAccessToken } from './accessToken';

export async function logoutSession(): Promise<void> {
    try {
        await logout();
    } catch {
        // Clear local session even if the network request fails.
    }

    clearAccessToken();
}
