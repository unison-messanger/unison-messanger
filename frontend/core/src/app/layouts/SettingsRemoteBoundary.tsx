import { Component, Suspense, type FC, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { AuthLoading, Button, MessengerEmptyState, Text } from '@unison-messanger/ui-kit';
import { useTranslation } from '@/shared/i18n';

class RemoteErrorBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
    state = { failed: false };

    static getDerivedStateFromError() {
        return { failed: true };
    }

    render() {
        return this.state.failed ? this.props.fallback : this.props.children;
    }
}

export const SettingsRemoteBoundary: FC<{ children: ReactNode }> = ({ children }) => {
    const { t } = useTranslation();
    const navigate = useNavigate();

    return (
        <RemoteErrorBoundary fallback={
            <MessengerEmptyState
                title={t('messenger.settings')}
                hint={t('settings.loadError')}
                action={<>
                    <Button onClick={() => window.location.reload()}><Text>{t('settings.retry')}</Text></Button>
                    <Button variant="ghost" onClick={() => navigate('/')}><Text>{t('messenger.backToChats')}</Text></Button>
                </>}
            />
        }>
            <Suspense fallback={<AuthLoading label={t('settings.loading')} />}>
                {children}
            </Suspense>
        </RemoteErrorBoundary>
    );
};
