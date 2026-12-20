import { afterEach, expect, it, vi } from 'vitest';
import { makeStore } from '@/app/store';
import { fetchChat } from '@/entities/chat/store/chatStore';
import { setProfile } from '@/entities/user/store/userStore';
import { clearUserPreviews, getCachedUserPreview, resolveUserPreview, seedUserPreviews } from '@/entities/user/model/userPreview';
import { clearAccessToken, getAccessToken, setAccessToken } from '@/shared/auth';
import { logoutCurrentSession } from './useLogout';

afterEach(() => {
    clearAccessToken();
    clearUserPreviews();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
});

function setup() {
    const store = makeStore();
    const navigate = vi.fn();
    const request = vi.fn();
    vi.stubEnv('PUBLIC_API_URL', 'https://api.example.test');
    vi.stubGlobal('fetch', request);
    setAccessToken('session');
    store.dispatch(setProfile({
        id: 'alice', username: 'alice', displayName: 'Alice', avatar: '', bio: '',
        createdAt: '', updatedAt: '', avatars: [],
    }));
    store.dispatch(fetchChat.pending('pending-id', 'room'));
    seedUserPreviews([{ id: 'bob', name: 'Bob', avatarUrl: null }]);
    return { store, navigate, request };
}

it('revokes the server session, clears the profile, previews and pending chat, then replaces the route', async () => {
    const { store, navigate, request } = setup();
    request.mockResolvedValueOnce(Response.json({ ok: true }));
    await logoutCurrentSession(store.dispatch, navigate);
    expect(request).toHaveBeenCalledWith('https://api.example.test/auth/logout', expect.objectContaining({
        method: 'POST', credentials: 'include', headers: expect.objectContaining({ Authorization: 'Bearer session' }),
    }));
    expect(getAccessToken()).toBeNull();
    expect(getCachedUserPreview('bob')).toBeUndefined();
    expect(store.getState()).toEqual(makeStore().getState());
    expect(navigate).toHaveBeenCalledWith('/login', { replace: true });
});

it('keeps the session available for retry when revocation fails', async () => {
    const { store, navigate, request } = setup();
    request.mockRejectedValueOnce(new Error('Offline'));
    await expect(logoutCurrentSession(store.dispatch, navigate)).rejects.toThrow('Offline');
    expect(getAccessToken()).toBe('session');
    expect(store.getState().user.profile?.id).toBe('alice');
    expect(navigate).not.toHaveBeenCalled();
});

it('does not clear a newly authenticated session on a delayed logout response', async () => {
    const { store, navigate, request } = setup();
    request.mockResolvedValueOnce(Response.json({ ok: true }));
    const pending = logoutCurrentSession(store.dispatch, navigate);
    setAccessToken('new-session');
    await pending;
    expect(getAccessToken()).toBe('new-session');
    expect(navigate).not.toHaveBeenCalled();
});

it('does not repopulate the preview cache if a previous request completes after logout', async () => {
    const { store, navigate, request } = setup();
    let complete!: (response: Response) => void;
    request.mockReturnValueOnce(new Promise<Response>(resolve => { complete = resolve; }))
        .mockResolvedValueOnce(Response.json({ ok: true }));
    const preview = resolveUserPreview('carol');
    await vi.waitFor(() => expect(request).toHaveBeenCalledOnce());
    await logoutCurrentSession(store.dispatch, navigate);
    setAccessToken('new-session');
    seedUserPreviews([{ id: 'carol', name: 'New name', avatarUrl: null }]);
    complete(Response.json({ id: 'carol', displayName: 'Old name' }));
    await preview;
    expect(getCachedUserPreview('carol')?.name).toBe('New name');
});
