'use client';

import { I18nProvider } from './I18nProvider';
import { StoreProvider } from './StoreProvider';

interface ProvidersProps {
    children: React.ReactNode;
}

export const Providers = ({ children }: ProvidersProps) => {
    return (
        <StoreProvider>
            <I18nProvider>{children}</I18nProvider>
        </StoreProvider>
    );
};
