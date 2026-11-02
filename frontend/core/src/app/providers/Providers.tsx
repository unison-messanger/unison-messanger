import { I18nProvider } from './I18nProvider';
import { StoreProvider } from './StoreProvider';
import { AuthProvider } from './AuthProvider';
import { type FC } from 'react';

interface ProvidersProps {
    children: React.ReactNode;
}

export const Providers: FC<ProvidersProps> = ({ children }) => {
    return (
        <StoreProvider>
            <I18nProvider>
                <AuthProvider>{children}</AuthProvider>
            </I18nProvider>
        </StoreProvider>
    );
};
