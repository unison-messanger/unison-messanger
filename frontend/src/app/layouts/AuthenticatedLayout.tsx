import type { ComponentType, ReactNode } from 'react';
import { Outlet } from 'react-router';
import type { UserProfile } from '@/entities/user';
import { useRequireAuth } from '@/entities/user';
import { AuthLoading } from '@/shared/ui';

interface MessengerLayoutProps {
    profile: UserProfile;
    children: ReactNode;
}

interface AuthenticatedLayoutProps {
    Layout: ComponentType<MessengerLayoutProps>;
}

export function AuthenticatedLayout({ Layout }: AuthenticatedLayoutProps) {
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
