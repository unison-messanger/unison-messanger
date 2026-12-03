import { useAppSelector } from '@/app/store';
import { selectUserProfile } from '@/entities/user';
import type { NotificationsSettingsActions } from '../../../../contracts/settings';
import { browserAlertsAvailable, setNotificationPreference, useNotificationPreferences } from './notificationPreferences';

export function useNotificationSettings(): NotificationsSettingsActions | undefined {
    const accountId = useAppSelector(selectUserProfile)?.id ?? null;
    const preferences = useNotificationPreferences(accountId);
    if (!accountId) return undefined;

    const available = browserAlertsAvailable();
    return {
        unreadBadges: preferences.unreadBadges,
        browserAlerts: available && preferences.browserAlerts && Notification.permission === 'granted',
        browserAlertsAvailable: available,
        setUnreadBadges: (unreadBadges) => setNotificationPreference(accountId, { unreadBadges }),
        setBrowserAlerts: async (browserAlerts) => {
            if (browserAlerts && (!available || await Notification.requestPermission() !== 'granted')) {
                return false;
            }
            setNotificationPreference(accountId, { browserAlerts });
            return true;
        },
    };
}
