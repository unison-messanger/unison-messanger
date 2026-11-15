import { useEffect, useReducer } from 'react';

function secondsUntil(deadline: number) {
    return Math.max(0, Math.ceil((deadline - Date.now()) / 1_000));
}

export function useOtpResendCountdown(resendAvailableAt = 0): number {
    const [, refresh] = useReducer((tick: number) => tick + 1, 0);

    useEffect(() => {
        if (secondsUntil(resendAvailableAt) === 0) {
            return;
        }

        const timerId = window.setInterval(() => {
            refresh();
            if (secondsUntil(resendAvailableAt) === 0) {
                window.clearInterval(timerId);
            }
        }, 1_000);

        return () => window.clearInterval(timerId);
    }, [resendAvailableAt]);

    return secondsUntil(resendAvailableAt);
}
