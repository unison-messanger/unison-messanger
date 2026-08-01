import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { PageShell } from '@/shared/ui';

export const metadata: Metadata = {
    title: 'Профиль | Unison',
};

export default function OnboardingLayout({ children }: { children: ReactNode }) {
    return <PageShell>{children}</PageShell>;
}
