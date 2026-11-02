import { afterEach, expect, it, vi } from 'vitest';
import { getAccessToken, setAccessToken } from 'auth/client';
import { apiRequest } from '@/shared/api/http/client';
import { authClient, clearAccessToken } from './index';

vi.mock('@/shared/config', () => ({
    getApiBaseUrl: () => 'https://api.example.test',
}));

afterEach(() => {
    clearAccessToken();
    vi.unstubAllGlobals();
});

it('uses the auth workspace token for core API requests and logout', async () => {
    clearAccessToken();
    const fetchMock = vi.fn()
        .mockResolvedValueOnce(Response.json({ accessToken: 'otp-token' }))
        .mockResolvedValueOnce(Response.json({ id: 'user-1' }))
        .mockResolvedValueOnce(Response.json({ ok: true }));
    vi.stubGlobal('fetch', fetchMock);

    const { accessToken } = await authClient.verifyOtp({
        phone: '+79991234567',
        code: '123456',
    });
    setAccessToken(accessToken);
    await apiRequest('/users/user-1');

    expect(fetchMock).toHaveBeenNthCalledWith(1, 'https://api.example.test/auth/otp/verify',
        expect.objectContaining({
            method: 'POST',
            credentials: 'include',
            body: JSON.stringify({ phone: '+79991234567', code: '123456' }),
        }));
    expect(fetchMock).toHaveBeenNthCalledWith(2, 'https://api.example.test/users/user-1',
        expect.objectContaining({
            credentials: 'include',
            headers: expect.objectContaining({ Authorization: 'Bearer otp-token' }),
        }));

    await authClient.logoutSession();
    expect(getAccessToken()).toBeNull();
});
