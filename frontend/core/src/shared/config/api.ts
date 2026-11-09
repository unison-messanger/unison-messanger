const DEFAULT_API_BASE_URL = 'http://localhost:8000';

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
