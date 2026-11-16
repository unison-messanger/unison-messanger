const DEFAULT_API_BASE_URL = 'http://localhost:4000';
const DEFAULT_CHAT_API_BASE_URL = 'http://localhost:8080';

function readEnvUrl(...values: Array<string | undefined>): string | undefined {
    for (const value of values) {
        if (value) {
            return value.replace(/\/$/, '');
        }
    }

    return undefined;
}

export function getApiBaseUrl(): string {
    return (
        readEnvUrl(process.env.PUBLIC_API_URL, process.env.NEXT_PUBLIC_API_URL) ||
        DEFAULT_API_BASE_URL
    );
}

export function getChatApiBaseUrl(): string {
    return (
        readEnvUrl(
            process.env.PUBLIC_CHAT_API_URL,
            process.env.PUBLIC_API_URL,
            process.env.NEXT_PUBLIC_API_URL,
        ) || DEFAULT_CHAT_API_BASE_URL
    );
}

export function getChatWebSocketUrl(): URL {
    const url = new URL('/ws', getChatApiBaseUrl());
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    return url;
}
