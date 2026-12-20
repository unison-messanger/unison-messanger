export function showBootstrapError(error: unknown, labels?: { message: string; retry: string }): void {
    console.error('Failed to start STREAM', error);
    const russian = navigator.language.startsWith('ru');
    const copy = labels ?? (russian
        ? { message: 'Не удалось загрузить STREAM. Проверьте подключение к сети.', retry: 'Повторить' }
        : { message: 'Could not load STREAM. Check your connection.', retry: 'Retry' });
    if (!labels) document.documentElement.lang = russian ? 'ru' : 'en';

    const status = document.getElementById('bootstrap-status');
    const retry = document.getElementById('bootstrap-retry');
    document.getElementById('bootstrap-progress')?.remove();

    if (status) {
        status.textContent = copy.message;
    }

    if (retry) {
        retry.textContent = copy.retry;
        retry.hidden = false;
        retry.addEventListener('click', () => window.location.reload(), { once: true });
    }
}
