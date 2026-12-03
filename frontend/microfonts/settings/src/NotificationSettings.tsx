import { useState, type FC } from 'react';
import { Text } from '@unison-messanger/ui-kit';
import type { NotificationsSettingsActions, SettingsPageProps } from '../../../contracts/settings';
import styles from './NotificationSettings.module.css';

interface NotificationSettingsProps {
    actions: NotificationsSettingsActions;
    messages: SettingsPageProps['messages'];
}

export const NotificationSettings: FC<NotificationSettingsProps> = ({ actions, messages }) => {
    const [pending, setPending] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const message = (name: string) => messages[`settings.notifications.${name}`] ?? name;

    const changeBrowserAlerts = async (enabled: boolean) => {
        setPending(true);
        setError(null);
        try {
            if (!await actions.setBrowserAlerts(enabled)) setError('permissionDenied');
        } catch {
            setError('saveFailed');
        } finally {
            setPending(false);
        }
    };

    return (
        <fieldset className={styles.section} aria-busy={pending}>
            <Text as="legend" className={styles.title}>{message('title')}</Text>
            <Text as="p" className={styles.hint}>{message('hint')}</Text>
            <Text as="label" className={styles.option}>
                <Text>{message('unreadBadges')}</Text>
                <input type="checkbox" checked={actions.unreadBadges} onChange={(event) => {
                    setError(null);
                    try {
                        actions.setUnreadBadges(event.target.checked);
                    } catch {
                        setError('saveFailed');
                    }
                }} />
            </Text>
            <Text as="label" className={styles.option}>
                <Text>{message('browserAlerts')}</Text>
                <input type="checkbox" checked={actions.browserAlerts} disabled={pending || !actions.browserAlertsAvailable}
                    onChange={(event) => { void changeBrowserAlerts(event.target.checked); }} />
            </Text>
            {!actions.browserAlertsAvailable ? <Text as="p" className={styles.hint}>{message('unavailable')}</Text> : null}
            {error ? <Text as="p" role="alert" className={styles.hint}>{message(error)}</Text> : null}
        </fieldset>
    );
};
