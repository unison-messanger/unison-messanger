import { Suspense, type ComponentType, type ReactNode, type FC } from 'react';
import { Outlet } from 'react-router';
import type { UserProfile } from '@/entities/user';
import { useRequireAuth } from '@/entities/user';
import { AuthLoading } from '@unison-messanger/ui-kit';
import { useTranslation } from '@/shared/i18n';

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
    const loading = <AuthLoading label={t('common.loading')} />;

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
