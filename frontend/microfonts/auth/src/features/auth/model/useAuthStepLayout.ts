import { useEffect, useMemo, useState } from 'react';
import type { AuthClient, AuthLayoutType, AuthStepLayout } from '../../../../../../contracts/auth';
import { useAuthRuntime } from '../../../runtime';
import { getFallbackAuthStepLayout } from './getFallbackAuthStepLayout';
import type { AuthStep } from './types';

interface LoadedLayouts {
    client: AuthClient;
    locale: string;
    layouts: Partial<Record<AuthLayoutType, AuthStepLayout>>;
}

export function useAuthStepLayout(step: AuthStep) {
    const { client, locale } = useAuthRuntime();
    const type = step === 1 ? 'phone' : 'otp';
    const getStepLayout = client.getStepLayout;
    const [loaded, setLoaded] = useState<LoadedLayouts>();
    const layouts = loaded?.client === client && loaded.locale === locale ? loaded.layouts : undefined;
    const settled = layouts?.[type];
    const fallback = useMemo(() => getFallbackAuthStepLayout(type, locale), [type, locale]);
    const isLoading = Boolean(getStepLayout && !settled);

    useEffect(() => {
        if (!getStepLayout || !isLoading) {
            return;
        }

        const controller = new AbortController();

        const load = async () => {
            let layout: AuthStepLayout;
            try {
                layout = await getStepLayout({ type, locale, signal: controller.signal });
            } catch {
                layout = fallback;
            }

            if (!controller.signal.aborted) {
                setLoaded((previous) => ({
                    client,
                    locale,
                    layouts: {
                        ...(previous?.client === client && previous.locale === locale ? previous.layouts : {}),
                        [type]: layout,
                    },
                }));
            }
        };

        void load();
        return () => controller.abort();
    }, [client, fallback, getStepLayout, isLoading, locale, type]);

    const layout = settled ?? fallback;
    const phone = type === 'phone' && !isLoading ? layout : layouts?.phone;
    const otp = type === 'otp' && !isLoading ? layout : layouts?.otp;

    return {
        layout,
        isLoading,
        phoneLayout: phone?.type === 'phone' ? phone : undefined,
        otpLayout: otp?.type === 'otp' ? otp : undefined,
    };
}
