import { useRef, type FC } from 'react';
import { Provider } from 'react-redux';
import { makeStore, type AppStore } from '@/app/store';

interface StoreProviderProps {
    children: React.ReactNode;
}

export const StoreProvider: FC<StoreProviderProps> = ({ children }) => {
    const storeRef = useRef<AppStore | null>(null);

    if (!storeRef.current) {
        storeRef.current = makeStore();
    }

    return <Provider store={storeRef.current}>{children}</Provider>;
};
