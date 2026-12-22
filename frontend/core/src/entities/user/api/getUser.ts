import { apiRequest } from '@/shared/api/http';
import type { UserProfile } from '../model/types';

export function getUser(id: string, signal?: AbortSignal): Promise<UserProfile> {
    return apiRequest<UserProfile>(`/users/${encodeURIComponent(id)}`, {
        method: 'GET',
        signal,
    });
}
