import { Outlet } from 'react-router';
import { PageShell } from '@/shared/ui';

export function AuthPageLayout() {
    return (
        <PageShell>
            <Outlet />
        </PageShell>
    );
}
