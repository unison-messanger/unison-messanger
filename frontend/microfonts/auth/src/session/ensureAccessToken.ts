import type { RefreshSessionResponse } from '../api/refreshSession';
import {
    clearAccessToken,
    getAccessToken,
    setAccessToken,
} from './accessToken';

const REFRESH_TIMEOUT_MS = 8_000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
            reject(new Error('Request timeout'));
        }, ms);

        promise.then(
            (value) => {
                clearTimeout(timer);
                resolve(value);
            },
            (error) => {
                clearTimeout(timer);
                reject(error);
            },
        );
    });
}

export async function ensureAccessToken(
    refreshSession: () => Promise<RefreshSessionResponse>,
): Promise<string | null> {
    const existing = getAccessToken();

    if (existing) {
        return existing;
    }

    try {
        const { accessToken } = await withTimeout(refreshSession(), REFRESH_TIMEOUT_MS);
        setAccessToken(accessToken);
        return accessToken;
    } catch {
        clearAccessToken();
        return null;
    }
}
