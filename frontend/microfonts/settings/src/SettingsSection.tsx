import { useState, type FC } from 'react';
import { SettingsChoice } from '@unison-messanger/ui-kit';
import type { SettingsPageProps } from '../../../contracts/settings';
import { MessengerHelp } from './MessengerHelp';
import { NotificationSettings } from './NotificationSettings';
import { SecuritySettings } from './SecuritySettings';
import { settingsLabels } from './settingsLabels';

export const SettingsSection: FC<{ section: string } & SettingsPageProps> = ({ section, ...props }) => {
    const [themeFailed, setThemeFailed] = useState(false);
    const copy = settingsLabels(props);
    if (section === 'security' && props.security) return <SecuritySettings actions={props.security} locale={props.locale} showSessions={false} />;
    if (section === 'notifications' && props.notifications) return <NotificationSettings actions={props.notifications} messages={props.messages} />;
    if (section === 'help') return <MessengerHelp locale={props.locale} expanded />;
    if (section === 'appearance' && props.appearance) return <SettingsChoice label={copy.theme} hint={copy.themeHint}
        options={(['system', 'light', 'dark'] as const).map(value => ({ value, label: copy[value] }))}
        value={props.appearance.theme} error={themeFailed ? copy.themeFailed : undefined} onChange={value => {
            if (value !== 'system' && value !== 'light' && value !== 'dark') return;
            setThemeFailed(false);
            try { props.appearance?.onThemeChange(value); } catch { setThemeFailed(true); }
        }} />;
    return null;
};
