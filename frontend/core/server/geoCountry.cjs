function getClientIp(request) {
    const forwardedFor = request.headers['x-forwarded-for'];

    if (typeof forwardedFor === 'string' && forwardedFor.trim()) {
        return forwardedFor.split(',')[0]?.trim() ?? null;
    }

    const realIp = request.headers['x-real-ip'];

    if (typeof realIp === 'string' && realIp.trim()) {
        return realIp.trim();
    }

    return request.socket?.remoteAddress ?? null;
}

async function fetchCountryCodeByIp(ip) {
    try {
        const url = ip
            ? `http://ip-api.com/json/${ip}?fields=status,countryCode`
            : 'http://ip-api.com/json/?fields=status,countryCode';

        const response = await fetch(url, {
            signal: AbortSignal.timeout(5000),
        });

        if (!response.ok) {
            return null;
        }

        const data = await response.json();

        if (data.status === 'success' && data.countryCode) {
            return data.countryCode.toUpperCase();
        }
    } catch {
        return null;
    }

    return null;
}

async function resolveCountryCode(request) {
    const clientIp = getClientIp(request);
    const isLocalhost =
        !clientIp ||
        clientIp === '127.0.0.1' ||
        clientIp === '::1' ||
        clientIp.startsWith('::ffff:127.') ||
        clientIp.startsWith('::');

    return isLocalhost ? fetchCountryCodeByIp() : fetchCountryCodeByIp(clientIp);
}

function sendJson(response, statusCode, payload) {
    const body = JSON.stringify(payload);
    response.statusCode = statusCode;
    response.setHeader('Content-Type', 'application/json; charset=utf-8');
    response.setHeader('Cache-Control', 'no-store');
    response.end(body);
}

function geoCountryMiddleware(request, response) {
    void resolveCountryCode(request)
        .then((countryCode) => {
            sendJson(response, 200, { countryCode });
        })
        .catch(() => {
            sendJson(response, 200, { countryCode: null });
        });
}

function attachGeoCountryRoute(app) {
    if (typeof app?.get === 'function') {
        app.get('/api/geo/country', geoCountryMiddleware);
    }
}

module.exports = { attachGeoCountryRoute, geoCountryMiddleware, resolveCountryCode };
