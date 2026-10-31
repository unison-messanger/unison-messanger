import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    clearAccessToken,
    createAuthClient,
    getAccessToken,
    setAccessToken,
    subscribeAccessToken,
    type AuthRequest,
} from './client';
import { getAccessToken as getUiAccessToken } from './session/accessToken';

describe('auth client', () => {
    const request = vi.fn<AuthRequest>();
    const client = createAuthClient(request as AuthRequest);

    beforeEach(() => {
        request.mockReset();
        clearAccessToken();
    });

    afterEach(() => {
        clearAccessToken();
        vi.useRealTimers();
    });

    it('refreshes a missing token and shares it with the login UI', async () => {
        request.mockResolvedValue({ accessToken: 'refreshed-token' });
        const listener = vi.fn();
        const unsubscribe = subscribeAccessToken(listener);

        try {
            await expect(client.ensureAccessToken()).resolves.toBe('refreshed-token');
            expect(request).toHaveBeenCalledWith('/auth/refresh', { method: 'POST' });
            expect(getAccessToken()).toBe('refreshed-token');
            expect(getUiAccessToken()).toBe('refreshed-token');
            expect(listener).toHaveBeenCalledOnce();
        } finally {
            unsubscribe();
        }
    });

    it('reuses an existing token without refreshing the session', async () => {
        setAccessToken('existing-token');

        await expect(client.ensureAccessToken()).resolves.toBe('existing-token');
        expect(request).not.toHaveBeenCalled();
    });

    it('returns to the guest state when refresh fails', async () => {
        request.mockRejectedValue(new Error('Offline'));

        await expect(client.ensureAccessToken()).resolves.toBeNull();
        expect(getAccessToken()).toBeNull();
    });

    it('stops waiting for refresh and ignores a late token', async () => {
        vi.useFakeTimers();
        let completeRefresh!: (value: { accessToken: string }) => void;
        request.mockReturnValue(new Promise((resolve) => { completeRefresh = resolve; }));

        const token = client.ensureAccessToken();
        await vi.advanceTimersByTimeAsync(8_000);
        await expect(token).resolves.toBeNull();

        completeRefresh({ accessToken: 'late-token' });
        await Promise.resolve();
        expect(getAccessToken()).toBeNull();
    });

    it('clears the shared token when logout fails', async () => {
        setAccessToken('existing-token');
        request.mockRejectedValue(new Error('Offline'));

        await expect(client.logoutSession()).resolves.toBeUndefined();
        expect(request).toHaveBeenCalledWith('/auth/logout', { method: 'POST' });
        expect(getUiAccessToken()).toBeNull();
    });
});
