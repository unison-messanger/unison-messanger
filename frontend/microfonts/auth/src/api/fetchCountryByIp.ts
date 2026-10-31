interface GeoCountryResponse {
    countryCode: string | null;
}

export async function fetchCountryByIp(): Promise<string | null> {
    try {
        const response = await fetch('/api/geo/country', {
            signal: AbortSignal.timeout(5000),
        });

        if (!response.ok) {
            return null;
        }

        const data: GeoCountryResponse = await response.json();

        return data.countryCode;
    } catch {
        return null;
    }
}
