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
        keys: 'Devices with encryption keys',
        revoke: 'Revoke key',
        revokeConfirm: 'This device will lose access to new encrypted messages. Revoke its key?',
        empty: 'No sessions or devices to display',
        failed: 'Could not load or update the list',
    },
};

type KeyDevice = { id: string; createdAt?: string };

export const SessionSettings: FC<{ actions: SecuritySettingsActions; fingerprint: string; locale: string }> = ({
    actions, fingerprint, locale,
}) => {
    const labels = locale.startsWith('ru') ? copy.ru : copy.en;
    const [sessions, setSessions] = useState<DeviceSession[]>([]);
    const [keys, setKeys] = useState<KeyDevice[]>([]);
    const [pending, setPending] = useState<string | null>(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        let active = true;
        void actions.readSessions().then(value => { if (active) setSessions(value); })
            .catch(() => { if (active) setFailed(true); });
        void actions.readEncryptionDevices().then(value => { if (active) setKeys(value); })
            .catch(() => { if (active) setFailed(true); });
        return () => { active = false; };
    }, [actions]);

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
        <Text as="h3">{labels.sessions}</Text>
        {failed && <Text as="p" role="alert">{labels.failed}</Text>}
        {!sessions.length && !keys.length && !failed && <Text as="p">{labels.empty}</Text>}
        {sessions.length > 0 && <ul className={styles.sessions}>
            {sessions.map(session => <li key={session.id} className={styles.item}>
                <Text>{session.userAgent || labels.unknown}</Text>
                <Text as="time" dateTime={session.lastSeenAt}>{new Date(session.lastSeenAt).toLocaleString(locale)}</Text>
                {session.current ? <Text>{labels.active}</Text> : (
                    <Button variant="secondary" disabled={pending !== null} onClick={() => { void revoke(session.id, true); }}>
                        {labels.signOut}
                    </Button>
                )}
            </li>)}
        </ul>}
        <Text as="h3">{labels.keys}</Text>
        {keys.length > 0 && <ul className={styles.sessions}>
            {keys.map(device => <li key={device.id} className={styles.item}>
                <Text as="code" className={styles.fingerprint}>{device.id}</Text>
                {device.id !== fingerprint && fingerprint && (
                    <Button variant="secondary" disabled={pending !== null} onClick={() => { void revoke(device.id, false); }}>
                        {labels.revoke}
                    </Button>
                )}
            </li>)}
        </ul>}
    </>;
};
