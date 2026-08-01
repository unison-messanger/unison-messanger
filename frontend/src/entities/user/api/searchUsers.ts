import { apiRequest } from '@/shared/api';
import type { UserProfile } from '../model/types';

export interface SearchUsersResponse {
    items: UserProfile[];
}

export async function searchUsers(
    query: string,
    limit = 20,
): Promise<SearchUsersResponse> {
    const params = new URLSearchParams({
        q: query,
        limit: String(limit),
    });

    const response = await apiRequest<{ items?: UserProfile[] }>(
        `/users/search?${params.toString()}`,
    );

    return { items: response.items ?? [] };
}
