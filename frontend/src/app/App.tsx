import { RouterProvider, type RouterProviderProps } from 'react-router';
import { applyRemoteStaticAssets } from '@/shared/config/staticAssets';
import { Providers } from './providers';

applyRemoteStaticAssets();

export function App({ router }: Pick<RouterProviderProps, 'router'>) {
    return (
        <Providers>
            <RouterProvider router={router} />
        </Providers>
    );
}
