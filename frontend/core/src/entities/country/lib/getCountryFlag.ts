export function getCountryFlag(countryCode: string): string {
    const code = countryCode.toUpperCase();

    if (code.length !== 2) {
        return '';
    }

    return [...code]
        .map((char) => String.fromCodePoint(0x1f1e6 - 65 + char.charCodeAt(0)))
        .join('');
}
