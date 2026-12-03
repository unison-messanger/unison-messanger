import { useSyncExternalStore } from 'react';

interface NotificationPreferences {
    unreadBadges: boolean;
    browserAlerts: boolean;
}

const preferenceEvent = 'unison:notification-preferences-changed';

function storageKey(accountId: string) {
    return `unison:notification-preferences:${accountId}`;
}

function readSnapshot(accountId: string | null) {
    if (!accountId) return '';
    try {
        return localStorage.getItem(storageKey(accountId)) ?? '';
    } catch {
        return '';
    }
}

function parsePreferences(snapshot: string): NotificationPreferences {
    let value: Partial<NotificationPreferences> | null = null;
    try { value = JSON.parse(snapshot) as Partial<NotificationPreferences>; } catch { /* Use defaults. */ }
    return { unreadBadges: value?.unreadBadges !== false, browserAlerts: value?.browserAlerts === true };
}

function subscribe(onChange: () => void) {
    window.addEventListener(preferenceEvent, onChange);
    window.addEventListener('storage', onChange);
    return () => {
        window.removeEventListener(preferenceEvent, onChange);
        window.removeEventListener('storage', onChange);
    };
}

export function useNotificationPreferences(accountId: string | null) {
    const snapshot = useSyncExternalStore(subscribe, () => readSnapshot(accountId), () => '');
    return parsePreferences(snapshot);
}

export function setNotificationPreference(accountId: string, changes: Partial<NotificationPreferences>) {
    const current = parsePreferences(readSnapshot(accountId));
    localStorage.setItem(storageKey(accountId), JSON.stringify({ ...current, ...changes }));
    window.dispatchEvent(new Event(preferenceEvent));
}

export function browserAlertsAvailable() {
    return typeof Notification !== 'undefined' && window.isSecureContext;
}
