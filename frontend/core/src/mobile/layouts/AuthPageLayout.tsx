import { Outlet } from 'react-router';
import { PageShell } from '@unison-messanger/ui-kit';
import { type FC } from 'react';

export const AuthPageLayout: FC = () => {
    return (
        <PageShell>
            <Outlet />
        </PageShell>
    );
}
