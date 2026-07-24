import type { AuthSessionState, AuthStep } from './types';

const STORAGE_KEY = 'unison.auth.flow';

export const defaultAuthSession: AuthSessionState = {
    step: 1,
    countryCode: '',
    phone: '',
};

const listeners = new Set<() => void>();

let memoryCache: AuthSessionState = defaultAuthSession;
let hasHydratedFromStorage = false;

function isAuthStep(value: unknown): value is AuthStep {
    return value === 1 || value === 2;
}

function isValidSession(value: unknown): value is AuthSessionState {
    if (!value || typeof value !== 'object') {
        return false;
    }

    const candidate = value as Partial<AuthSessionState>;

    return (
        isAuthStep(candidate.step) &&
        typeof candidate.countryCode === 'string' &&
        typeof candidate.phone === 'string'
    );
}

function isSameSession(left: AuthSessionState, right: AuthSessionState): boolean {
    return (
        left.step === right.step &&
        left.countryCode === right.countryCode &&
        left.phone === right.phone
    );
}

function readSessionFromStorage(): AuthSessionState {
    try {
        const raw = sessionStorage.getItem(STORAGE_KEY);

        if (!raw) {
            return defaultAuthSession;
        }

        const parsed: unknown = JSON.parse(raw);

        if (!isValidSession(parsed)) {
            return defaultAuthSession;
        }

        if (parsed.step === 2 && (!parsed.countryCode || !parsed.phone)) {
            return {
                ...defaultAuthSession,
                countryCode: parsed.countryCode,
                phone: parsed.phone,
            };
        }

        return parsed;
    } catch {
        return defaultAuthSession;
    }
}

function emitAuthSessionChange() {
    listeners.forEach((listener) => listener());
}

export function subscribeAuthSession(listener: () => void) {
    listeners.add(listener);

    return () => {
        listeners.delete(listener);
    };
}

export function getAuthSessionSnapshot(): AuthSessionState {
    if (!hasHydratedFromStorage) {
        const stored = readSessionFromStorage();
        memoryCache = stored;
        hasHydratedFromStorage = true;
        return memoryCache;
    }

    return memoryCache;
}

export function getAuthSessionServerSnapshot(): AuthSessionState {
    return defaultAuthSession;
}

export function updateAuthSession(
    updater: (current: AuthSessionState) => AuthSessionState,
): void {
    if (!hasHydratedFromStorage) {
        memoryCache = readSessionFromStorage();
        hasHydratedFromStorage = true;
    }

    const next = updater(memoryCache);

    if (isSameSession(memoryCache, next)) {
        return;
    }

    memoryCache = next;
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    emitAuthSessionChange();
}

export function clearAuthSession(): void {
    memoryCache = defaultAuthSession;
    hasHydratedFromStorage = true;
    sessionStorage.removeItem(STORAGE_KEY);
    emitAuthSessionChange();
}
