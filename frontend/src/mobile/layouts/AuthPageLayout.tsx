import { Outlet } from 'react-router';
import { PageShell } from '@/shared/ui';
import { type FC } from 'react';

export const AuthPageLayout: FC = () => {
    return (
        <PageShell>
            <Outlet />
        </PageShell>
    );
}
