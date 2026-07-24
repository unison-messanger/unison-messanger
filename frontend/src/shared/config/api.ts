const DEFAULT_API_BASE_URL = 'http://localhost:4000';

export function getApiBaseUrl(): string {
    return process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') || DEFAULT_API_BASE_URL;
}
