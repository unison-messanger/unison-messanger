import { apiRequest } from '@/shared/api/http';
import type { UserProfile } from '../model/types';
import { appendAvatar } from './avatarFile';

export interface CreateProfileParams {
    username: string;
    displayName: string;
    bio?: string;
    avatarFile?: File;
}

type CreatedProfile = UserProfile & { avatarUploadFailed?: boolean };

export async function createProfile(params: CreateProfileParams): Promise<CreatedProfile> {
    const formData = new FormData();
    formData.append('username', params.username);
    formData.append('displayName', params.displayName);

    if (params.bio) {
        formData.append('bio', params.bio);
    }

    if (params.avatarFile) {
        appendAvatar(formData, params.avatarFile);
    }

    return apiRequest<CreatedProfile>('/users/me', {
        method: 'POST',
        body: formData,
    });
}
