export function showBootstrapError(error: unknown): void {
    console.error('Failed to start Unison', error);

    const status = document.getElementById('bootstrap-status');
    const retry = document.getElementById('bootstrap-retry');

    if (status) {
        status.textContent = 'Не удалось загрузить приложение. Проверьте соединение и повторите попытку.';
    }

    if (retry) {
        retry.hidden = false;
        retry.addEventListener('click', () => window.location.reload(), { once: true });
    }
}
