import { extractPhoneDigits } from '@/shared/lib/phone';
import { countries } from '@/entities/country/model/countries';
import type { Country } from '@/entities/country/model/types';

const DIAL_CODE_PREFERENCES: Record<string, string> = {
    '1': 'US',
    '7': 'RU',
};

const countriesByDialLength = [...countries].sort(
    (left, right) => right.dialCode.length - left.dialCode.length,
);

function pickCountryByDialDigits(digits: string): Country | null {
    const matches = countriesByDialLength.filter((country) =>
        digits.startsWith(country.dialCode),
    );

    if (matches.length === 0) {
        return null;
    }

    const dialCode = matches[0].dialCode;
    const sameDialMatches = matches.filter((country) => country.dialCode === dialCode);
    const preferredCode = DIAL_CODE_PREFERENCES[dialCode];
    const preferredCountry = sameDialMatches.find((country) => country.code === preferredCode);

    return preferredCountry ?? sameDialMatches[0];
}

export function detectCountryFromPhoneInput(rawValue: string): {
    countryCode: string;
    nationalDigits: string;
} | null {
    const trimmed = rawValue.trim();

    if (!trimmed || trimmed === '+') {
        return null;
    }

    const digits = extractPhoneDigits(rawValue);

    if (!digits) {
        return null;
    }

    if (digits.startsWith('8')) {
        return {
            countryCode: 'RU',
            nationalDigits: digits.slice(1),
        };
    }

    const country = pickCountryByDialDigits(digits);

    if (!country) {
        return null;
    }

    return {
        countryCode: country.code,
        nationalDigits: digits.slice(country.dialCode.length),
    };
}
