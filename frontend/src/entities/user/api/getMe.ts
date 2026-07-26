import { apiRequest } from '@/shared/api/http';
import type { UserProfile } from '../model/types';

export function getMe(): Promise<UserProfile> {
    return apiRequest<UserProfile>('/users/me', {
        method: 'GET',
    });
}
