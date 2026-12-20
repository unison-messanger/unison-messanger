import { apiRequest } from '@/shared/api/http';
import type { UserProfile } from '../model/types';
import { appendAvatar } from './avatarFile';

interface ProfileUpdate {
    displayName: string;
    bio: string;
    status: string;
    discoverable: boolean;
    showStatus: boolean;
}

export function getOwnProfile(): Promise<UserProfile> {
    return apiRequest<UserProfile>('/users/me');
}

export function updateProfile(payload: ProfileUpdate): Promise<UserProfile> {
    return apiRequest<UserProfile>('/users/me', { method: 'PATCH', body: payload });
}

export async function uploadAvatar(file: File): Promise<UserProfile> {
    const body = new FormData();
    appendAvatar(body, file);
    return apiRequest<UserProfile>('/users/me/avatars', { method: 'POST', body });
}

export function deleteAvatar(avatarId: string): Promise<UserProfile> {
    return apiRequest<UserProfile>(`/users/me/avatars/${encodeURIComponent(avatarId)}`, { method: 'DELETE' });
}
