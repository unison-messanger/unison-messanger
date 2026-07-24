'use client';

import { useCallback, useState, useSyncExternalStore } from 'react';
import {
    getAuthSessionServerSnapshot,
    getAuthSessionSnapshot,
    subscribeAuthSession,
    updateAuthSession,
} from './authSession';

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

    const goToCodeStep = useCallback(() => {
        setCode('');
        updateAuthSession((current) => ({
            ...current,
            step: 2,
        }));
    }, []);

    const goToPhoneStep = useCallback(() => {
        setCode('');
        updateAuthSession((current) => ({
            ...current,
            step: 1,
        }));
    }, []);

    return {
        isReady,
        step: session.step,
        countryCode: session.countryCode,
        phone: session.phone,
        code,
        setCode,
        setCountryCode,
        setPhone,
        goToCodeStep,
        goToPhoneStep,
    };
}
