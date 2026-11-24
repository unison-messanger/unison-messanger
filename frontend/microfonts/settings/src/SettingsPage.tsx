import type { FC } from 'react';
import '@unison-messanger/ui-kit/styles.css';
import type { SettingsPageProps } from '../../../contracts/settings';
import { useSettingsPage } from './useSettingsPage';
import { SettingsView } from './SettingsView';

export const SettingsPage: FC<SettingsPageProps> = (props) => {
    const viewProps = useSettingsPage(props);
    return <SettingsView {...viewProps} />;
};
