import type { FC } from 'react';
import { DesktopSettingsView } from '@unison-messanger/ui-kit';
import '@unison-messanger/ui-kit/styles.css';
import type { SettingsPageProps } from '../../../../../contracts/settings';
import { useSettingsPage } from '../../useSettingsPage';

export const SettingsPage: FC<SettingsPageProps> = (props) => {
    const viewProps = useSettingsPage(props);
    return <DesktopSettingsView {...viewProps} />;
};
