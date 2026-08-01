'use client';

import type { ReactNode } from 'react';
import { useRequireAuth } from '@/entities/user';
import { AuthLoading } from '@/shared/ui';
import { MessengerLayout } from '@/widgets/messenger-layout';

export default function AuthenticatedMessengerLayout({
    children,
}: {
    children: ReactNode;
}) {
    const { status, profile } = useRequireAuth();

    if (status !== 'ready' || !profile) {
        return <AuthLoading />;
    }

    return <MessengerLayout profile={profile}>{children}</MessengerLayout>;
}
