import { RouterProvider, type RouterProviderProps } from 'react-router';
import { UiKitProvider } from '@unison-messanger/ui-kit';
import { applyRemoteStaticAssets, mediaFileUrl } from '@/shared/config/staticAssets';
import { Providers } from './providers';
import { type FC } from 'react';

applyRemoteStaticAssets();

export const App: FC<Pick<RouterProviderProps, 'router'>> = ({ router }) => {
    return (
        <UiKitProvider resolveAssetUrl={mediaFileUrl}>
            <Providers>
                <RouterProvider router={router} />
            </Providers>
        </UiKitProvider>
    );
}
