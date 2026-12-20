interface GeoCountryResponse {
    countryCode: string | null;
}

export async function fetchSuggestedCountry(): Promise<string | null> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
        const response = await fetch('/api/geo/country', {
            signal: controller.signal,
        });

        if (!response.ok) {
            return null;
        }

        const data: GeoCountryResponse = await response.json();

        return data.countryCode;
    } catch {
        return null;
    } finally {
        clearTimeout(timeout);
    }
}
