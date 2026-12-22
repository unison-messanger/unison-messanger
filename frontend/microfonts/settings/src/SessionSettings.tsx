import { Button, Text } from '@unison-messanger/ui-kit';
import { useEffect, useState, type FC } from 'react';
import type { DeviceSession, SecuritySettingsActions } from '../../../contracts/settings';
import styles from './SecuritySettings.module.css';

const copy = {
    ru: {
        sessions: 'Активные сеансы',
        active: 'Текущий сеанс',
        unknown: 'Браузер не определён',
        signOut: 'Завершить сеанс',
        logout: 'Выйти на этом устройстве',
        logoutFailed: 'Сеанс не завершён. Проверьте подключение и повторите попытку.',
        thisDevice: 'Это устройство',
        keys: 'Устройства с ключами шифрования',
        revoke: 'Отозвать ключ',
        revokeConfirm: 'Устройство потеряет доступ к новым зашифрованным сообщениям. Отозвать ключ?',
        empty: 'Нет сеансов или устройств для отображения',
        failed: 'Не удалось загрузить или обновить список',
    },
    en: {
        sessions: 'Active sessions',
        active: 'Current session',
        unknown: 'Unknown browser',
        signOut: 'Sign out session',
        logout: 'Sign out on this device',
        logoutFailed: 'You are still signed in. Check your connection and try again.',
        thisDevice: 'This device',
        keys: 'Devices with encryption keys',
        revoke: 'Revoke key',
        revokeConfirm: 'This device will lose access to new encrypted messages. Revoke its key?',
        empty: 'No sessions or devices to display',
        failed: 'Could not load or update the list',
    },
};

type KeyDevice = { id: string; createdAt?: string };

export const SessionSettings: FC<{
    actions: SecuritySettingsActions;
    fingerprint: string;
    locale: string;
    onLogout?: () => Promise<void>;
    showSessions?: boolean;
}> = ({
    actions, fingerprint, locale, onLogout, showSessions = true,
}) => {
    const labels = locale.startsWith('ru') ? copy.ru : copy.en;
    const [sessions, setSessions] = useState<DeviceSession[]>([]);
    const [keys, setKeys] = useState<KeyDevice[]>([]);
    const [pending, setPending] = useState<string | null>(null);
    const [failed, setFailed] = useState(false);
    const [logoutFailed, setLogoutFailed] = useState(false);

    useEffect(() => {
        let active = true;
        if (showSessions) void actions.readSessions().then(value => { if (active) setSessions(value); })
            .catch(() => { if (active) setFailed(true); });
        void actions.readEncryptionDevices().then(value => { if (active) setKeys(value); })
            .catch(() => { if (active) setFailed(true); });
        return () => { active = false; };
    }, [actions, showSessions]);

    async function logout() {
        if (!onLogout || pending !== null) return;
        setPending('logout');
        setLogoutFailed(false);
        try {
            await onLogout();
        } catch {
            setLogoutFailed(true);
        } finally {
            setPending(null);
        }
    }

    async function revoke(id: string, isSession: boolean) {
        if (!isSession && !window.confirm(labels.revokeConfirm)) return;
        setPending(id);
        setFailed(false);
        try {
            if (isSession) {
                await actions.revokeSession(id);
                setSessions(current => current.filter(session => session.id !== id));
            } else {
                await actions.revokeEncryptionDevice(id);
                setKeys(current => current.filter(device => device.id !== id));
            }
        } catch {
            setFailed(true);
        } finally {
            setPending(null);
        }
    }

    return <>
        {showSessions ? <Text as="h3">{labels.sessions}</Text> : null}
        {showSessions && onLogout && <Button variant="secondary" disabled={pending !== null} onClick={() => { void logout(); }}>
            {labels.logout}
        </Button>}
        {logoutFailed && <Text as="p" role="alert">{labels.logoutFailed}</Text>}
        {failed && <Text as="p" role="alert">{labels.failed}</Text>}
        {!sessions.length && !keys.length && !failed && <Text as="p">{labels.empty}</Text>}
        {showSessions && sessions.length > 0 && <ul className={styles.sessions}>
            {sessions.map(session => <li key={session.id} className={styles.item}>
                <Text>{session.userAgent || labels.unknown}</Text>
                <Text as="time" dateTime={session.lastSeenAt}>{new Date(session.lastSeenAt).toLocaleString(locale)}</Text>
                {session.current ? <Text>{labels.active}</Text> : (
                    <Button variant="secondary" disabled={pending !== null} onClick={() => { void revoke(session.id, true); }}
                        aria-label={`${labels.signOut} · ${session.userAgent || labels.unknown} · ${new Date(session.lastSeenAt).toLocaleString(locale)}`}>
                        {labels.signOut}
                    </Button>
                )}
            </li>)}
        </ul>}
        <Text as="h3">{labels.keys}</Text>
        {keys.length > 0 && <ul className={styles.sessions}>
            {keys.map(device => <li key={device.id} className={styles.item}>
                <Text as="code" className={styles.fingerprint}>{device.id}</Text>
                {device.id === fingerprint && <Text>{labels.thisDevice}</Text>}
                {device.id !== fingerprint && fingerprint && (
                    <Button variant="secondary" disabled={pending !== null} onClick={() => { void revoke(device.id, false); }}
                        aria-label={`${labels.revoke} · ${device.id}`}>
                        {labels.revoke}
                    </Button>
                )}
            </li>)}
        </ul>}
    </>;
};
