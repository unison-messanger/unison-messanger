import { refreshSession } from '@/shared/api';
import {
    clearAccessToken,
    getAccessToken,
    setAccessToken,
} from '@/shared/auth';

export async function ensureAccessToken(): Promise<string | null> {
    const existing = getAccessToken();

    if (existing) {
        return existing;
    }

    try {
        const { accessToken } = await refreshSession();
        setAccessToken(accessToken);
        return accessToken;
    } catch {
        clearAccessToken();
        return null;
    }
}
