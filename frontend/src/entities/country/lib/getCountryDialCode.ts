import { countries } from '@/entities/country/model/countries';

export function getCountryDialCode(countryCode: string): string {
    return countries.find((country) => country.code === countryCode)?.dialCode ?? '';
}
