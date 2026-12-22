import type { FC } from 'react';
import { MobileSettingsView } from '@unison-messanger/ui-kit';
import '@unison-messanger/ui-kit/styles.css';
import type { SettingsPageProps } from '../../../../../contracts/settings';
import { DeviceSettings } from '../DeviceSettings';
import { SettingsSection } from '../../SettingsSection';
import { useSettingsPage } from '../../useSettingsPage';

export const SettingsPage: FC<SettingsPageProps> = (props) => {
    const viewProps = useSettingsPage(props);
    const section = viewProps.activeSection;
    if (section?.id === 'devices' && props.security) return <DeviceSettings actions={props.security} locale={props.locale} messages={props.messages} onBack={viewProps.onBack} />;
    return <MobileSettingsView {...viewProps} activeSection={section ? {
        ...section, content: <SettingsSection key={section.id} {...props} section={section.id} />,
    } : null} />;
};
