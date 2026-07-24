import { countries } from '@/entities/country/model/countries';

export function isSupportedCountryCode(code: string): boolean {
    return countries.some((country) => country.code === code);
}
