export function showBootstrapError(error: unknown, labels?: { message: string; retry: string }): void {
    console.error('Failed to start Unison', error);

    const status = document.getElementById('bootstrap-status');
    const retry = document.getElementById('bootstrap-retry');
    document.getElementById('bootstrap-progress')?.remove();

    if (status && labels) {
        status.textContent = labels.message;
    }

    if (retry) {
        if (labels) retry.textContent = labels.retry;
        retry.hidden = false;
        retry.addEventListener('click', () => window.location.reload(), { once: true });
    }
}
