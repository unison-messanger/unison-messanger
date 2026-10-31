import { createContext, useContext, useMemo, type ReactNode } from 'react';

export type UiKitAssetUrlResolver = (key: string) => string;

export interface UiKitConfig {
    resolveAssetUrl?: UiKitAssetUrlResolver;
}

export interface UiKitProviderProps extends UiKitConfig {
    children: ReactNode;
}

const UiKitConfigContext = createContext<UiKitConfig>({});

export function UiKitProvider({ children, resolveAssetUrl }: UiKitProviderProps) {
    const config = useMemo(() => ({ resolveAssetUrl }), [resolveAssetUrl]);

    return (
        <UiKitConfigContext.Provider value={config}>
            {children}
        </UiKitConfigContext.Provider>
    );
}

export function useUiKitConfig(): UiKitConfig {
    return useContext(UiKitConfigContext);
}
