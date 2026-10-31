import { Outlet } from 'react-router';
import { PageShell } from '@unison/ui-kit';
import { type FC } from 'react';

export const AuthPageLayout: FC = () => {
    return (
        <PageShell>
            <Outlet />
        </PageShell>
    );
}
