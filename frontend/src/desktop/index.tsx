import { createRoot } from 'react-dom/client';
import { App } from '@/app/App';
import '@/app/globals.css';
import { router } from './router';

export function bootstrap() {
    document.documentElement.dataset.platform = 'desktop';

    const root = document.getElementById('root');

    if (!root) {
        throw new Error('Root element #root was not found');
    }

    createRoot(root).render(<App router={router} />);
}
