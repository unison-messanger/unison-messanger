import type { FC } from 'react';
import { DesktopSettingsView } from '@unison-messanger/ui-kit';
import '@unison-messanger/ui-kit/styles.css';
import type { SettingsPageProps } from '../../../../../contracts/settings';
import { NotificationSettings } from '../../NotificationSettings';
import { MessengerHelp } from '../../MessengerHelp';
import { SecuritySettings } from '../../SecuritySettings';
import { useSettingsPage } from '../../useSettingsPage';

export const SettingsPage: FC<SettingsPageProps> = (props) => {
    const viewProps = useSettingsPage(props);
    return <DesktopSettingsView {...viewProps} extraSections={<>
        {props.security ? <SecuritySettings actions={props.security} locale={props.locale} onLogout={props.onLogout} /> : null}
        {props.notifications ? <NotificationSettings actions={props.notifications} messages={props.messages} /> : null}
        <MessengerHelp locale={props.locale} />
    </>} />;
};
