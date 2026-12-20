import { useEffect } from 'react';
import { isSupportedCountryCode } from '../../../entities/country';
import { fetchSuggestedCountry } from '../../../api/fetchSuggestedCountry';

export function useAutoDetectCountry(
    setCountryCode: (value: string | ((current: string) => string)) => void,
) {
    useEffect(() => {
        let isCancelled = false;

        const detectCountry = async () => {
            const detectedCountryCode = await fetchSuggestedCountry();

            if (
                isCancelled ||
                !detectedCountryCode ||
                !isSupportedCountryCode(detectedCountryCode)
            ) {
                return;
            }

            setCountryCode((currentCountryCode) => currentCountryCode || detectedCountryCode);
        };

        detectCountry();

        return () => {
            isCancelled = true;
        };
    }, [setCountryCode]);
}
