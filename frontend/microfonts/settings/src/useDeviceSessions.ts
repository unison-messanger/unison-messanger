import { useEffect, useRef, useState } from 'react';
import type { DeviceSessionsViewProps } from '@unison-messanger/ui-kit';
import type { DeviceSession, SecuritySettingsActions } from '../../../contracts/settings';
import type { Translations } from '../../../contracts/tanker';
import { deviceSessionLabels } from './deviceSessionLabels';
import { sessionDescription, terminateDeviceSessions, type SessionTarget } from './deviceSessions';

export function useDeviceSessions(actions: SecuritySettingsActions, locale: string, messages: Translations): Omit<DeviceSessionsViewProps, 'onBack'> {
    const labels = deviceSessionLabels(locale, messages);
    const [sessions, setSessions] = useState<DeviceSession[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<'loadFailed' | 'actionFailed' | null>(null);
    const [attempt, setAttempt] = useState(0);
    const [editing, setEditing] = useState(false);
    const [target, setTarget] = useState<SessionTarget | null>(null);
    const [pending, setPending] = useState(false);
    const locked = useRef(false);
    const [now, setNow] = useState(Date.now);
    useEffect(() => {
        let active = true;
        setLoading(true);
        setError(null);
        void actions.readSessions().then(value => { if (active) setSessions(value); })
            .catch(() => { if (active) setError('loadFailed'); })
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [actions, attempt]);
    useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), 60000);
        return () => window.clearInterval(timer);
    }, []);
    const current = sessions.find(session => session.current);
    const others = sessions.filter(session => !session.current);
    const selected = target?.type === 'session' ? sessions.find(session => session.id === target.id) : undefined;
    const confirm = async () => {
        if (!target || locked.current) return;
        locked.current = true;
        setPending(true);
        setError(null);
        try {
            const result = await terminateDeviceSessions(actions, target);
            setSessions(result.sessions);
            if (result.failed) setError('actionFailed');
        } catch { setError('actionFailed'); }
        finally { locked.current = false; setPending(false); setTarget(null); }
    };
    const created = selected && Number.isFinite(Date.parse(selected.createdAt)) ? `${labels.created}: ${new Date(selected.createdAt).toLocaleString(locale)}` : '';
    return {
        title: labels.title, backLabel: labels.back, hint: labels.hint, labels,
        currentDevice: current ? sessionDescription({ ...current, userAgent: current.userAgent || (typeof navigator === 'undefined' ? '' : navigator.userAgent) }, locale, labels, now) : undefined,
        otherDevices: others.map(session => sessionDescription(session, locale, labels, now)),
        loading, editing, pending, error: error ? labels[error] : undefined,
        canTerminateOthers: Boolean(current && others.length && !pending && !loading),
        confirmation: target ? { title: target.type === 'others' ? labels.terminateOthers : labels.terminate,
            description: target.type === 'others' ? labels.confirmOthers : labels.confirmOne,
            detail: selected ? [sessionDescription(selected, locale, labels, now).name, selected.userAgent, created].filter(Boolean).join('\n') : undefined } : undefined,
        onEdit: () => { if (!pending) setEditing(value => !value); },
        onRetry: () => { if (!pending) setAttempt(value => value + 1); },
        onSelectSession: id => { if (!pending && sessions.some(session => session.id === id && !session.current)) setTarget({ type: 'session', id }); },
        onTerminateOthers: () => { if (current && others.length && !pending) setTarget({ type: 'others' }); },
        onConfirm: () => { void confirm(); }, onCancel: () => { if (!pending) setTarget(null); },
    };
}
