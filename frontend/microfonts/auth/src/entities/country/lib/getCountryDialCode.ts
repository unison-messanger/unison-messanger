import { countries } from '../model/countries';

export function getCountryDialCode(countryCode: string): string {
    return countries.find((country) => country.code === countryCode)?.dialCode ?? '';
}
