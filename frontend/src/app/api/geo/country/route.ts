import { NextResponse } from 'next/server';

interface GeoCountryResponse {
    countryCode: string | null;
}

function getClientIp(request: Request): string | null {
    const forwardedFor = request.headers.get('x-forwarded-for');

    if (forwardedFor) {
        return forwardedFor.split(',')[0]?.trim() ?? null;
    }

    return request.headers.get('x-real-ip');
}

async function fetchCountryCodeByIp(ip?: string): Promise<string | null> {
    try {
        const url = ip
            ? `http://ip-api.com/json/${ip}?fields=status,countryCode`
            : 'http://ip-api.com/json/?fields=status,countryCode';

        const response = await fetch(url, {
            signal: AbortSignal.timeout(5000),
            next: { revalidate: 86400 },
        });

        if (!response.ok) {
            return null;
        }

        const data: { status?: string; countryCode?: string } = await response.json();

        if (data.status === 'success' && data.countryCode) {
            return data.countryCode.toUpperCase();
        }
    } catch {
        return null;
    }

    return null;
}

export async function GET(request: Request) {
    const clientIp = getClientIp(request);

    const isLocalhost =
        !clientIp || clientIp === '127.0.0.1' || clientIp.startsWith('::');

    const countryCode = isLocalhost
        ? await fetchCountryCodeByIp()
        : await fetchCountryCodeByIp(clientIp);

    return NextResponse.json({ countryCode } satisfies GeoCountryResponse);
}
