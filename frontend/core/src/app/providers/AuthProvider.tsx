import { useMemo, type FC, type ReactNode } from 'react';
import { AuthProvider as AuthMicrofrontendProvider, type AuthRuntime } from 'auth/runtime';
import { resolveAuthenticatedLandingPath } from '@/entities/user';
import { authClient } from '@/shared/auth';
import { useTranslation } from '@/shared/i18n';
import { mediaFileUrl } from '@/shared/config/staticAssets';

interface AuthProviderProps {
    children: ReactNode;
}

export const AuthProvider: FC<AuthProviderProps> = ({ children }) => {
    const { locale } = useTranslation();
    const value = useMemo<AuthRuntime>(() => ({
        client: authClient,
        locale,
        resolveAuthenticatedLandingPath,
        resolveAssetUrl: mediaFileUrl,
    }), [locale]);

    return <AuthMicrofrontendProvider value={value}>{children}</AuthMicrofrontendProvider>;
};
