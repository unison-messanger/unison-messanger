import type { ComponentType, ReactNode, FC } from 'react';
import { Outlet } from 'react-router';
import type { UserProfile } from '@/entities/user';
import { useRequireAuth } from '@/entities/user';
import { AuthLoading } from '@unison-messanger/ui-kit';

interface MessengerLayoutProps {
    profile: UserProfile;
    children: ReactNode;
}

interface AuthenticatedLayoutProps {
    Layout: ComponentType<MessengerLayoutProps>;
}

export const AuthenticatedLayout: FC<AuthenticatedLayoutProps> = ({ Layout }) => {
    const { status, profile } = useRequireAuth();

    if (status !== 'ready' || !profile) {
        return <AuthLoading />;
    }

    return (
        <Layout profile={profile}>
            <Outlet />
        </Layout>
    );
}
