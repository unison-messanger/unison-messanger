import { useEffect, useMemo, useState } from 'react';
import type { AuthClient, AuthLayoutType, AuthStepLayout } from '../../../../../../contracts/auth';
import { useAuthRuntime } from '../../../runtime';
import { getTranslatedAuthStepLayout } from './getTranslatedAuthStepLayout';
import type { AuthStep } from './types';

interface LoadedLayouts {
    client: AuthClient;
    locale: string;
    layouts: Partial<Record<AuthLayoutType, AuthStepLayout | null>>;
}

export function useAuthStepLayout(step: AuthStep) {
    const { client, locale, translations, isLoadingTranslations } = useAuthRuntime();
    const type = step === 1 ? 'phone' : 'otp';
    const getStepLayout = client.getStepLayout;
    const [loaded, setLoaded] = useState<LoadedLayouts>();
    const layouts = loaded?.client === client && loaded.locale === locale ? loaded.layouts : undefined;
    const isLoadingPublication = Boolean(getStepLayout && layouts?.[type] === undefined);

    useEffect(() => {
        if (!getStepLayout || !isLoadingPublication) {
            return;
        }

        const controller = new AbortController();

        const load = async () => {
            let layout: AuthStepLayout | null;
            try {
                layout = await getStepLayout({ type, locale, signal: controller.signal });
            } catch {
                layout = null;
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
    }, [client, getStepLayout, isLoadingPublication, locale, type]);

    const { phone, otp } = useMemo(() => {
        const select = (stepType: AuthLayoutType) => {
            const published = layouts?.[stepType];
            if ((getStepLayout && published === undefined) || isLoadingTranslations) {
                return undefined;
            }
            return translations ? getTranslatedAuthStepLayout(stepType, translations, published) : published ?? undefined;
        };

        return { phone: select('phone'), otp: select('otp') };
    }, [getStepLayout, isLoadingTranslations, layouts, translations]);

    const layout = type === 'phone' ? phone : otp;
    const isLoading = !layout && (isLoadingPublication || isLoadingTranslations);

    return {
        layout,
        isLoading,
        isUnavailable: !layout && !isLoading,
        phoneLayout: phone?.type === 'phone' ? phone : undefined,
        otpLayout: otp?.type === 'otp' ? otp : undefined,
    };
}
