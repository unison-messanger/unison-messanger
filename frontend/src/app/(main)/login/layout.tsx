import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { PageShell } from '@/shared/ui';

export const metadata: Metadata = {
    title: 'Вход | Unison',
};

export default function LoginLayout({ children }: { children: ReactNode }) {
    return <PageShell>{children}</PageShell>;
}
