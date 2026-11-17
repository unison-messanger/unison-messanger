import { createRoot } from 'react-dom/client';
import { App } from '@/app/App';
import type { InitialI18n } from '@/shared/i18n';
import '@/app/globals.css';
import { router } from './router';

export function bootstrap(initialI18n: InitialI18n) {
    document.documentElement.dataset.platform = 'desktop';

    const root = document.getElementById('root');

    if (!root) {
        throw new Error('Root element #root was not found');
    }

    createRoot(root).render(<App router={router} initialI18n={initialI18n} />);
}
