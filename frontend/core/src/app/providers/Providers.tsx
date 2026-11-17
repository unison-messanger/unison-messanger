import { I18nProvider } from './I18nProvider';
import { StoreProvider } from './StoreProvider';
import { AuthProvider } from './AuthProvider';
import { type FC } from 'react';
import type { InitialI18n } from '@/shared/i18n';

interface ProvidersProps {
    initialI18n: InitialI18n;
    children: React.ReactNode;
}

export const Providers: FC<ProvidersProps> = ({ initialI18n, children }) => {
    return (
        <StoreProvider>
            <I18nProvider initialI18n={initialI18n}>
                <AuthProvider>{children}</AuthProvider>
            </I18nProvider>
        </StoreProvider>
    );
};
