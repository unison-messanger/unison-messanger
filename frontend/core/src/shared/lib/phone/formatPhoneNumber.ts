import { AsYouType, isValidPhoneNumber, type CountryCode } from 'libphonenumber-js';

const TRUNK_PREFIX_COUNTRIES = new Set(['RU', 'KZ']);

export function extractPhoneDigits(value: string): string {
    return value.replace(/\D/g, '');
}

function mergeTrailingPairs(groups: string[]): string[] {
    const result = [...groups];

    while (result.length >= 2) {
        const prev = result[result.length - 2];
        const last = result[result.length - 1];

        if (prev.length === 2 && last.length === 2) {
            result.splice(result.length - 2, 2, prev + last);
            continue;
        }

        break;
    }

    return result;
}

function formatNationalPart(nationalPart: string): string {
    const groups = nationalPart.split(' ').filter(Boolean);
    return mergeTrailingPairs(groups).join(' ');
}

function stripTrunkPrefix(countryCode: string, digits: string): string {
    if (TRUNK_PREFIX_COUNTRIES.has(countryCode) && digits.startsWith('8')) {
        return digits.slice(1);
    }

    return digits;
}

export interface ParsedPhoneInput {
    nationalDigits: string;
    clearCountry: boolean;
}

export function parsePhoneInput(
    dialCode: string,
    countryCode: string,
    rawValue: string,
): ParsedPhoneInput {
    const trimmed = rawValue.trim();

    if (!trimmed || trimmed === '+') {
        return {
            nationalDigits: '',
            clearCountry: Boolean(countryCode),
        };
    }

    let digits = extractPhoneDigits(rawValue);

    if (!digits) {
        return {
            nationalDigits: '',
            clearCountry: Boolean(countryCode),
        };
    }

    if (!countryCode || !dialCode) {
        return {
            nationalDigits: digits,
            clearCountry: false,
        };
    }

    digits = stripTrunkPrefix(countryCode, digits);

    if (digits.startsWith(dialCode)) {
        const nationalDigits = digits.slice(dialCode.length);

        // Остался только код без "+", пользователь стирает префикс
        if (nationalDigits === '' && !trimmed.startsWith('+')) {
            return {
                nationalDigits: '',
                clearCountry: true,
            };
        }

        return {
            nationalDigits,
            clearCountry: false,
        };
    }

    // Остаток кода страны при Backspace (например "38" из "380") —
    // не считаем национальным номером, а сбрасываем страну.
    if (dialCode.startsWith(digits)) {
        return {
            nationalDigits: '',
            clearCountry: true,
        };
    }

    return {
        nationalDigits: digits,
        clearCountry: true,
    };
}

export function extractNationalDigits(
    dialCode: string,
    countryCode: string,
    rawValue: string,
): string {
    return parsePhoneInput(dialCode, countryCode, rawValue).nationalDigits;
}

export function formatPhoneNumber(
    countryCode: string,
    dialCode: string,
    nationalDigits: string,
): string {
    if (!nationalDigits) {
        return '';
    }

    if (!countryCode || !dialCode) {
        return nationalDigits;
    }

    const formatted = new AsYouType(countryCode as CountryCode).input(
        `+${dialCode}${nationalDigits}`,
    );
    const prefix = `+${dialCode} `;

    if (!formatted.startsWith(prefix)) {
        return formatted;
    }

    const nationalPart = formatted.slice(prefix.length);

    return `${prefix}${formatNationalPart(nationalPart)}`;
}

export function formatPhonePrefix(dialCode: string): string {
    return dialCode ? `+${dialCode}` : '+';
}

export function sanitizePhoneDraft(rawValue: string): string {
    const trimmed = rawValue.trim();

    if (!trimmed) {
        return '';
    }

    if (trimmed === '+') {
        return '+';
    }

    const hasLeadingPlus = trimmed.startsWith('+');
    const digits = extractPhoneDigits(trimmed);

    return hasLeadingPlus ? `+${digits}` : digits;
}

export function isPrefixOnlyInput(rawValue: string): boolean {
    return rawValue.trim().length > 0;
}

export function isPhoneNumberComplete(
    countryCode: string,
    dialCode: string,
    nationalDigits: string,
): boolean {
    if (!countryCode || !dialCode || !nationalDigits) {
        return false;
    }

    return isValidPhoneNumber(`+${dialCode}${nationalDigits}`, countryCode as CountryCode);
}

export function toE164Phone(dialCode: string, nationalDigits: string): string {
    return `+${dialCode}${nationalDigits}`;
}
