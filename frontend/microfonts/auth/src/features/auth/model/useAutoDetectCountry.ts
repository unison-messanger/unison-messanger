import { useEffect } from 'react';
import { isSupportedCountryCode } from '../../../entities/country';
import { fetchCountryByIp } from '../../../api/fetchCountryByIp';

export function useAutoDetectCountry(
    setCountryCode: (value: string | ((current: string) => string)) => void,
) {
    useEffect(() => {
        let isCancelled = false;

        const detectCountry = async () => {
            const detectedCountryCode = await fetchCountryByIp();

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
