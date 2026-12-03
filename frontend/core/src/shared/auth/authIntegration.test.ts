import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { getAccessToken, setAccessToken } from 'auth/client';
import { apiRequest } from '@/shared/api/http/client';
import { chatRequest } from '@/shared/api/http/chatClient';
import { subscribeChatSocket } from '@/shared/api/ws/chatSocket';
import { uploadChatMedia } from '@/entities/message/api/uploadChatMedia';
import { fetchAttachmentBlob } from '@/entities/message/api/fetchAttachment';
import { authClient, clearAccessToken } from './index';

beforeEach(() => {
    vi.stubEnv('PUBLIC_API_URL', 'https://api.example.test');
    vi.stubEnv('PUBLIC_CHAT_API_URL', 'https://chat.example.test');
});

afterEach(() => {
    clearAccessToken();
    vi.unstubAllEnvs();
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
    if (!accessToken) throw new Error('Expected an access token');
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

it('uses the gateway for profiles and the chat origin for chats, attachments and WebSocket', async () => {
    setAccessToken('shared-token');
    const fetchMock = vi.fn()
        .mockResolvedValueOnce(Response.json({ id: 'user-1' }))
        .mockResolvedValueOnce(Response.json({ rooms: [] }))
        .mockResolvedValueOnce(Response.json({ media_key: 'chats/photo', kind: 'image', mime_type: 'image/png', size_bytes: 5 }))
        .mockResolvedValueOnce(new Response('image'));
    vi.stubGlobal('fetch', fetchMock);
    const connect = vi.fn();
    class SocketMock {
        static OPEN = 1;
        static CONNECTING = 0;
        readyState = SocketMock.OPEN;
        close = vi.fn();
        constructor(url: URL, protocols: string[]) { connect(url.href, protocols); }
    }
    vi.stubGlobal('WebSocket', SocketMock);

    await apiRequest('/users/me');
    await chatRequest('/v1/rooms');
    await uploadChatMedia('room-1', new File(['image'], 'photo.png', { type: 'image/png' }), 'image');
    await fetchAttachmentBlob('room-1', 'attachment-1');
    const upload = fetchMock.mock.calls[2][1].body as FormData;
    const encrypted = upload.get('file') as File;
    expect(upload.get('encrypted')).toBe('true');
    expect(encrypted.name).toBe('encrypted.bin');
    expect(encrypted.type).toBe('application/octet-stream');
    expect(encrypted.size).toBe(21);
    const unsubscribe = subscribeChatSocket('shared-token', vi.fn());
    try {
        expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
            'https://api.example.test/users/me',
            'https://chat.example.test/v1/rooms',
            'https://chat.example.test/v1/rooms/room-1/media',
            'https://chat.example.test/v1/rooms/room-1/attachments/attachment-1',
        ]);
        for (const [, options] of fetchMock.mock.calls) {
            expect(options.headers.Authorization).toBe('Bearer shared-token');
        }
        expect(connect).toHaveBeenCalledWith('wss://chat.example.test/ws', ['bearer', 'shared-token']);
    } finally {
        unsubscribe();
    }
});
