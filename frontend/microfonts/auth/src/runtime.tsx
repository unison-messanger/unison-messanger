import { createContext, useContext, useEffect, useMemo, useState, type FC } from 'react';
import { UiKitProvider } from '@unison-messanger/ui-kit';
import '@unison-messanger/ui-kit/styles.css';
import type { AuthClient, AuthProviderProps, AuthRuntime, AuthTranslations } from '../../../contracts/auth';

export type { AuthProviderProps, AuthRuntime } from '../../../contracts/auth';

interface ResolvedAuthRuntime extends AuthRuntime {
    translations?: AuthTranslations;
    isLoadingTranslations: boolean;
}

interface LoadedTranslations {
    client: AuthClient;
    locale: string;
    translations?: AuthTranslations;
}

const AuthContext = createContext<ResolvedAuthRuntime | null>(null);

export const AuthProvider: FC<AuthProviderProps> = ({ value, children }) => {
    const { client, locale } = value;
    const [loaded, setLoaded] = useState<LoadedTranslations>();
    const settled = loaded?.client === client && loaded.locale === locale ? loaded : undefined;
    const getTranslations = client.getTranslations;
    const isLoadingTranslations = Boolean(getTranslations && !settled);

    useEffect(() => {
        if (!getTranslations || !isLoadingTranslations) {
            return;
        }

        const controller = new AbortController();
        const load = async () => {
            let translations: AuthTranslations | undefined;
            try {
                translations = await getTranslations(locale, controller.signal);
            } catch {
                // A published layout can still render if Tanker is unavailable.
            }
            if (!controller.signal.aborted) {
                setLoaded({ client, locale, translations });
            }
        };

        void load();
        return () => controller.abort();
    }, [client, getTranslations, isLoadingTranslations, locale]);

    const runtime = useMemo<ResolvedAuthRuntime>(() => ({
        ...value,
        translations: settled?.translations,
        isLoadingTranslations,
    }), [value, settled, isLoadingTranslations]);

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
