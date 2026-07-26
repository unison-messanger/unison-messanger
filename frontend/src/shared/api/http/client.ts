import { getApiBaseUrl } from '@/shared/config';
import { getAccessToken } from '@/shared/auth/accessToken';
import { ApiError } from './errors';

interface ApiRequestOptions extends Omit<RequestInit, 'body'> {
    body?: unknown;
}

interface ErrorPayload {
    statusCode?: number;
    message?: string | string[];
}

function getErrorMessage(payload: ErrorPayload | null, fallback: string): string {
    if (!payload?.message) {
        return fallback;
    }

    return Array.isArray(payload.message) ? payload.message.join(', ') : payload.message;
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
    const { body, headers, ...rest } = options;
    const accessToken = getAccessToken();
    const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;

    const response = await fetch(`${getApiBaseUrl()}${path}`, {
        ...rest,
        credentials: 'include',
        headers: {
            Accept: 'application/json',
            ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
            ...(body !== undefined && !isFormData ? { 'Content-Type': 'application/json' } : {}),
            ...headers,
        },
        body:
            body === undefined
                ? undefined
                : isFormData
                  ? (body as FormData)
                  : JSON.stringify(body),
    });

    const contentType = response.headers.get('content-type') ?? '';
    const isJson = contentType.includes('application/json');
    const payload = isJson ? ((await response.json()) as ErrorPayload & T) : null;

    if (!response.ok) {
        throw new ApiError(
            response.status,
            getErrorMessage(payload, response.statusText || 'Request failed'),
        );
    }

    return (payload ?? (undefined as T)) as T;
}
