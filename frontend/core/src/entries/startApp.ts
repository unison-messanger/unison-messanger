import { loadInitialI18n, type InitialI18n } from '@/shared/i18n/catalogs';
import { createTranslator } from '@/shared/i18n/lib/translator';
import { showBootstrapError } from './showBootstrapError';
import { applyThemePreference, readThemePreference } from '@/shared/lib/appearance';

export async function startApp(loadApp: () => Promise<{ bootstrap: (initialI18n: InitialI18n) => void }>) {
    applyThemePreference(readThemePreference());
    const [i18n, app] = await Promise.allSettled([loadInitialI18n(), loadApp()]);
    if (i18n.status === 'rejected') {
        showBootstrapError(i18n.reason);
        return;
    }

    const { locale, messages } = i18n.value.catalogs;
    document.documentElement.lang = locale;

    try {
        if (app.status === 'rejected') throw app.reason;
        app.value.bootstrap(i18n.value);
    } catch (error) {
        const t = createTranslator(messages);
        showBootstrapError(error, { message: t('bootstrap.loadError'), retry: t('settings.retry') });
    }
}
