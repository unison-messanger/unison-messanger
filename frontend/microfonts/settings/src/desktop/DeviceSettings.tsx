import type { FC } from 'react';
import { DesktopDeviceSessionsView } from '@unison-messanger/ui-kit';
import type { SecuritySettingsActions, SettingsPageProps } from '../../../../contracts/settings';
import { useDeviceSessions } from '../useDeviceSessions';

export const DeviceSettings: FC<Pick<SettingsPageProps, 'locale' | 'messages'> & { actions: SecuritySettingsActions; onBack: () => void }> = ({ actions, locale, messages, onBack }) => {
    const view = useDeviceSessions(actions, locale, messages);
    return <DesktopDeviceSessionsView {...view} onBack={onBack} />;
};
