import { apiRequest } from '@/shared/api/http';
import type { UserProfile } from '../model/types';

export function getUser(id: string): Promise<UserProfile> {
    return apiRequest<UserProfile>(`/users/${id}`, {
        method: 'GET',
    });
}
