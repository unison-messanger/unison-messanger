const ACCESS_TOKEN_KEY = 'unison.auth.accessToken';

const listeners = new Set<() => void>();

let memoryToken: string | null = null;
let hasHydrated = false;

function emit() {
    listeners.forEach((listener) => listener());
}

function readFromStorage(): string | null {
    try {
        return sessionStorage.getItem(ACCESS_TOKEN_KEY);
    } catch {
        return null;
    }
}

export function subscribeAccessToken(listener: () => void) {
    listeners.add(listener);

    return () => {
        listeners.delete(listener);
    };
}

export function getAccessTokenSnapshot(): string | null {
    if (!hasHydrated) {
        memoryToken = readFromStorage();
        hasHydrated = true;
    }

    return memoryToken;
}

export function getAccessTokenServerSnapshot(): string | null {
    return null;
}

export function getAccessToken(): string | null {
    return getAccessTokenSnapshot();
}

export function setAccessToken(token: string): void {
    memoryToken = token;
    hasHydrated = true;

    try {
        sessionStorage.setItem(ACCESS_TOKEN_KEY, token);
    } catch {
        // ignore quota / private mode
    }

    emit();
}

export function clearAccessToken(): void {
    memoryToken = null;
    hasHydrated = true;

    try {
        sessionStorage.removeItem(ACCESS_TOKEN_KEY);
    } catch {
        // ignore
    }

    emit();
}
