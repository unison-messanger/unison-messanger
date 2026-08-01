import { getAccessToken } from '@/shared/auth/accessToken';
import { getChatApiBaseUrl } from '@/shared/config';
import { ApiError } from './errors';

export async function chatRequest<T>(
    path: string,
    options: Omit<RequestInit, 'body'> & { body?: unknown } = {},
): Promise<T> {
    const { body, headers, ...rest } = options;
    const token = getAccessToken();
    const response = await fetch(`${getChatApiBaseUrl()}${path}`, {
        ...rest,
        headers: {
            Accept: 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
            ...headers,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!response.ok) {
        const error = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new ApiError(response.status, error?.error ?? 'Chat request failed');
    }
    if (response.status === 204) {
        return undefined as T;
    }
    const text = await response.text();
    if (!text) {
        return undefined as T;
    }
    return JSON.parse(text) as T;
}
