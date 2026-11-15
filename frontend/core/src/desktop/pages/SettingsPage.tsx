import { lazy, type FC } from 'react';
import { useNavigate } from 'react-router';
import { SettingsRemoteBoundary } from '@/app/layouts/SettingsRemoteBoundary';
import { useTranslation } from '@/shared/i18n';

const RemoteSettingsPage = lazy(async () => {
    const remote = await import('settings/desktop');
    if (remote.SETTINGS_CONTRACT_VERSION !== 1) throw new Error('Unsupported settings remote contract');
    return { default: remote.DesktopSettingsPage };
});

export const SettingsPage: FC = () => {
    const { locale, setLocale } = useTranslation();
    const navigate = useNavigate();

    return (
        <SettingsRemoteBoundary>
            <RemoteSettingsPage locale={locale} onLocaleChange={setLocale} onBack={() => navigate('/')} />
        </SettingsRemoteBoundary>
    );
};
