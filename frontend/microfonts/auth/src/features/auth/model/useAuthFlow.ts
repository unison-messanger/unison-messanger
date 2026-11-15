import { useCallback, useState, useSyncExternalStore } from 'react';
import {
    getAuthSessionServerSnapshot,
    getAuthSessionSnapshot,
    subscribeAuthSession,
    updateAuthSession,
} from './authSession';
import { OTP_RESEND_COOLDOWN_MS } from './types';

const subscribeIsClient = () => () => {};

export function useAuthFlow() {
    const isReady = useSyncExternalStore(subscribeIsClient, () => true, () => false);
    const session = useSyncExternalStore(
        subscribeAuthSession,
        getAuthSessionSnapshot,
        getAuthSessionServerSnapshot,
    );
    const [code, setCode] = useState('');

    const setCountryCode = useCallback((value: string | ((current: string) => string)) => {
        updateAuthSession((current) => ({
            ...current,
            countryCode: typeof value === 'function' ? value(current.countryCode) : value,
        }));
    }, []);

    const setPhone = useCallback((value: string) => {
        updateAuthSession((current) => ({
            ...current,
            phone: value,
        }));
    }, []);

    const goToCodeStep = useCallback((countryCode: string, phone: string) => {
        setCode('');
        updateAuthSession(() => ({
            step: 2,
            countryCode,
            phone,
            resendAvailableAt: Date.now() + OTP_RESEND_COOLDOWN_MS,
        }));
    }, []);

    const markOtpSent = useCallback(() => {
        updateAuthSession((current) => current.step === 2 ? {
            ...current,
            resendAvailableAt: Date.now() + OTP_RESEND_COOLDOWN_MS,
        } : current);
    }, []);

    const goToPhoneStep = useCallback(() => {
        setCode('');
        updateAuthSession(({ countryCode, phone }) => ({
            step: 1,
            countryCode,
            phone,
        }));
    }, []);

    return {
        isReady,
        step: session.step,
        countryCode: session.countryCode,
        phone: session.phone,
        resendAvailableAt: session.resendAvailableAt,
        code,
        setCode,
        setCountryCode,
        setPhone,
        goToCodeStep,
        goToPhoneStep,
        markOtpSent,
    };
}
