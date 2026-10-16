import { RouterProvider, type RouterProviderProps } from 'react-router';
import { applyRemoteStaticAssets } from '@/shared/config/staticAssets';
import { Providers } from './providers';
import { type FC } from 'react';

applyRemoteStaticAssets();

export const App: FC<Pick<RouterProviderProps, 'router'>> = ({ router }) => {
    return (
        <Providers>
            <RouterProvider router={router} />
        </Providers>
    );
}
