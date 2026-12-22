import type { DeviceSession, SecuritySettingsActions } from '../../../contracts/settings';

export type SessionTarget = { type: 'others' } | { type: 'session'; id: string };

/** Re-read the list before revocation so the current session is always excluded. */
export async function terminateDeviceSessions(actions: Pick<SecuritySettingsActions, 'readSessions' | 'revokeSession'>, target: SessionTarget) {
    const sessions = await actions.readSessions();
    if (target.type === 'others' && !sessions.some(session => session.current)) throw new Error('Current device is unknown');
    const selected = sessions.filter(session => target.type === 'others' ? !session.current : session.id === target.id);
    if (selected.some(session => session.current)) throw new Error('Cannot revoke the current session from the device list');
    const results = await Promise.allSettled(selected.map(session => actions.revokeSession(session.id)));
    const completed = new Set(selected.filter((_, index) => results[index].status === 'fulfilled').map(session => session.id));
    return { sessions: sessions.filter(session => !completed.has(session.id)), failed: results.some(result => result.status === 'rejected') };
}

export function describeDevice(userAgent: string) {
    const browserPatterns: [string, RegExp][] = [
        ['Microsoft Edge', /(?:Edg|EdgA|EdgiOS)\/([\d.]+)/], ['Opera', /(?:OPR|OPiOS)\/([\d.]+)/],
        ['Firefox', /(?:Firefox|FxiOS)\/([\d.]+)/], ['Chrome', /(?:Chrome|CriOS)\/([\d.]+)/],
        ['Safari', /Version\/([\d.]+).*Safari/],
    ];
    const match = browserPatterns.map(([name, pattern]) => ({ name, version: userAgent.match(pattern)?.[1] })).find(browser => browser.version);
    const browser = match ? `${match.name} ${match.version?.split('.').slice(0, match.name === 'Safari' ? 2 : 1).join('.')}` : '';
    if (/iPad/i.test(userAgent) || /Macintosh.*Mobile/i.test(userAgent)) return { browser, system: 'iPadOS', device: 'iPad', icon: 'tablet' as const };
    if (/iPhone|iPod/i.test(userAgent)) return { browser, system: 'iOS', device: 'iPhone', icon: 'phone' as const };
    if (/Android/i.test(userAgent)) return { browser, system: 'Android', device: 'Android', icon: /Mobile/i.test(userAgent) ? 'phone' as const : 'tablet' as const };
    if (/Windows/i.test(userAgent)) return { browser, system: 'Windows', device: 'windows', icon: 'desktop' as const };
    if (/Macintosh|Mac OS X/i.test(userAgent)) return { browser, system: 'macOS', device: 'Mac', icon: 'desktop' as const };
    if (/Linux/i.test(userAgent)) return { browser, system: 'Linux', device: 'linux', icon: 'desktop' as const };
    return { browser, system: '', device: '', icon: 'browser' as const };
}

export function deviceActivity(date: string, locale: string, fallback: string, now = Date.now()) {
    const timestamp = Date.parse(date);
    if (!Number.isFinite(timestamp)) return fallback;
    const seconds = Math.max(0, Math.floor((now - timestamp) / 1000));
    const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
    if (seconds < 60) return relative.format(0, 'second');
    if (seconds < 3600) return relative.format(-Math.floor(seconds / 60), 'minute');
    if (seconds < 86400) return relative.format(-Math.floor(seconds / 3600), 'hour');
    return new Date(timestamp).toLocaleDateString(locale);
}

export function sessionDescription(session: DeviceSession, locale: string, labels: {
    windows: string; linux: string; device: string; unknownBrowser: string; unknownSystem: string; unknownTime: string; currentSession: string;
}, now: number) {
    const info = describeDevice(session.userAgent);
    const device = info.device === 'windows' ? labels.windows : info.device === 'linux' ? labels.linux : info.device || labels.device;
    const browser = info.browser || labels.unknownBrowser;
    return {
        id: session.id,
        name: session.current || info.icon === 'phone' || info.icon === 'tablet' ? device : browser,
        description: session.current ? `${browser} · ${info.system || labels.unknownSystem}` : `STREAM · ${info.system || labels.unknownSystem}`,
        activity: session.current ? labels.currentSession : deviceActivity(session.lastSeenAt, locale, labels.unknownTime, now),
        icon: session.current || info.icon === 'phone' || info.icon === 'tablet' ? info.icon : 'browser' as const,
    };
}
