import { getApiBaseUrl } from '@/shared/config';
import { getAccessToken } from '@/shared/auth/accessToken';
import { ApiError } from './errors';

interface ApiRequestOptions extends Omit<RequestInit, 'body'> {
    body?: unknown;
    /** Override default request timeout in ms. Pass `0` to disable. */
    timeoutMs?: number;
}

interface ErrorPayload {
    statusCode?: number;
    message?: string | string[];
}

const DEFAULT_TIMEOUT_MS = 10_000;

function getErrorMessage(payload: ErrorPayload | null, fallback: string): string {
    if (!payload?.message) {
        return fallback;
    }

    return Array.isArray(payload.message) ? payload.message.join(', ') : payload.message;
}

function createTimeoutSignal(timeoutMs: number): AbortSignal | null {
    if (timeoutMs <= 0) {
        return null;
    }

    if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
        return AbortSignal.timeout(timeoutMs);
    }

    const controller = new AbortController();
    setTimeout(() => controller.abort(), timeoutMs);
    return controller.signal;
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
    const { body, headers, signal, timeoutMs = DEFAULT_TIMEOUT_MS, ...rest } = options;
    const accessToken = getAccessToken();
    const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
    const timeoutSignal = createTimeoutSignal(timeoutMs);

    let requestSignal = signal;
    if (timeoutSignal && signal) {
        const controller = new AbortController();
        const onAbort = () => controller.abort();
        signal.addEventListener('abort', onAbort, { once: true });
        timeoutSignal.addEventListener('abort', onAbort, { once: true });
        requestSignal = controller.signal;
    } else if (timeoutSignal) {
        requestSignal = timeoutSignal;
    }

    const response = await fetch(`${getApiBaseUrl()}${path}`, {
        ...rest,
        signal: requestSignal,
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
