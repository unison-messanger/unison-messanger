import { Suspense, useEffect, type ComponentType, type ReactNode, type FC } from 'react';
import { Outlet, useLocation } from 'react-router';
import type { UserProfile } from '@/entities/user';
import { getUserIdFromAccessToken, useRequireAuth } from '@/entities/user';
import { registerChatEncryptionDevice } from '@/entities/message/lib/chatEncryption';
import { getAccessToken } from '@/shared/auth';
import { AuthLoading } from '@unison-messanger/ui-kit';
import { useTranslation } from '@/shared/i18n';
import { useDocumentTitle } from '@/shared/lib';

interface MessengerLayoutProps {
    profile: UserProfile;
    children: ReactNode;
}

interface AuthenticatedLayoutProps {
    Layout: ComponentType<MessengerLayoutProps>;
}

export const AuthenticatedLayout: FC<AuthenticatedLayoutProps> = ({ Layout }) => {
    const { status, profile } = useRequireAuth();
    const { t } = useTranslation();
    const { pathname } = useLocation();
    const loading = <AuthLoading label={t('common.loading')} />;

    const title = pathname === '/settings' ? 'messenger.settings'
        : pathname === '/contacts' || pathname.startsWith('/friends/') ? 'messenger.contacts'
        : 'messenger.chats';
    useDocumentTitle(`${t(title)} | STREAM`);

    useEffect(() => {
        if (status !== 'ready' || !profile?.id) return;
        const token = getAccessToken();
        const viewerId = token ? getUserIdFromAccessToken(token) : null;
        if (viewerId) void registerChatEncryptionDevice(viewerId).catch(() => {});
    }, [status, profile?.id]);

    if (status !== 'ready' || !profile) {
        return loading;
    }

    return (
        <Suspense fallback={loading}>
            <Layout profile={profile}>
                <Outlet />
            </Layout>
        </Suspense>
    );
}
