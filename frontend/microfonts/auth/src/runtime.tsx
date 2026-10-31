import { createContext, useContext, useMemo, type FC } from 'react';
import { UiKitProvider } from '@unison-messanger/ui-kit';
import '@unison-messanger/ui-kit/styles.css';
import type { AuthProviderProps, AuthRuntime } from '../../../contracts/auth';
import { createAuthTranslator } from './i18n';

export type { AuthProviderProps, AuthRuntime } from '../../../contracts/auth';

interface ResolvedAuthRuntime extends AuthRuntime {
    t: ReturnType<typeof createAuthTranslator>;
}

const AuthContext = createContext<ResolvedAuthRuntime | null>(null);

export const AuthProvider: FC<AuthProviderProps> = ({ value, children }) => {
    const runtime = useMemo(() => ({
        ...value,
        t: createAuthTranslator(value.locale),
    }), [value]);

    return (
        <UiKitProvider resolveAssetUrl={value.resolveAssetUrl}>
            <AuthContext.Provider value={runtime}>{children}</AuthContext.Provider>
        </UiKitProvider>
    );
};

export function useAuthRuntime(): ResolvedAuthRuntime {
    const runtime = useContext(AuthContext);

    if (!runtime) {
        throw new Error('Auth components must be used within AuthProvider');
    }

    return runtime;
}
