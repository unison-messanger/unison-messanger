import type { ReactNode } from 'react';
import { PageShell } from '@/shared/ui';

export default function MainLayout({ children }: { children: ReactNode }) {
    return <PageShell>{children}</PageShell>;
}
