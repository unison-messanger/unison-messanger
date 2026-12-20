import { useNavigate, type NavigateFunction } from 'react-router';
import { useAppDispatch, type AppDispatch } from '@/app/store';
import { clearChat } from '@/entities/chat/store/chatStore';
import { clearProfile } from '@/entities/user/store/userStore';
import { clearUserPreviews } from '@/entities/user/model/userPreview';
import { authClient, clearAccessToken, getAccessToken } from '@/shared/auth';

export async function logoutCurrentSession(dispatch: AppDispatch, navigate: NavigateFunction) {
    const token = getAccessToken();
    // Until the server revokes the refresh cookie, reloading could sign the user back in.
    const result = await authClient.logout();
    if (!result?.ok) throw new Error('Session was not revoked');
    if (getAccessToken() !== token) return;

    clearAccessToken();
    clearUserPreviews();
    dispatch(clearChat());
    dispatch(clearProfile());
    await navigate('/login', { replace: true });
}

export function useLogout() {
    const dispatch = useAppDispatch();
    const navigate = useNavigate();
    return () => logoutCurrentSession(dispatch, navigate);
}
