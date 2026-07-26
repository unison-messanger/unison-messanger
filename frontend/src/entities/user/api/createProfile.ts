import { apiRequest } from '@/shared/api/http';
import type { UserProfile } from '../model/types';

export interface CreateProfileParams {
    username: string;
    displayName: string;
    bio?: string;
    avatarFile?: File;
}

export function createProfile(params: CreateProfileParams): Promise<UserProfile> {
    const formData = new FormData();
    formData.append('username', params.username);
    formData.append('displayName', params.displayName);

    if (params.bio) {
        formData.append('bio', params.bio);
    }

    if (params.avatarFile) {
        formData.append('file', params.avatarFile);
    }

    return apiRequest<UserProfile>('/users/me', {
        method: 'POST',
        body: formData,
    });
}
