import { RouterProvider, type RouterProviderProps } from 'react-router';
import { UiKitProvider } from '@unison-messanger/ui-kit';
import { applyRemoteStaticAssets, mediaFileUrl } from '@/shared/config/staticAssets';
import type { InitialI18n } from '@/shared/i18n';
import { Providers } from './providers';
import { type FC } from 'react';

applyRemoteStaticAssets();

export const App: FC<Pick<RouterProviderProps, 'router'> & { initialI18n: InitialI18n }> = ({ router, initialI18n }) => {
    return (
        <UiKitProvider resolveAssetUrl={mediaFileUrl}>
            <Providers initialI18n={initialI18n}>
                <RouterProvider router={router} />
            </Providers>
        </UiKitProvider>
    );
}
