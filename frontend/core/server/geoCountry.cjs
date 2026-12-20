// Suggest the region of the preferred browser locale without sending the
// user's address to a third party. The phone form allows manual selection.
async function resolveCountryCode(request) {
    const languages = request.headers['accept-language'];
    if (typeof languages !== 'string') return null;

    for (const entry of languages.split(',')) {
        const [tag, quality] = entry.trim().split(';');
        if (!tag || tag === '*' || (quality && Number(quality.trim().replace(/^q=/, '')) === 0)) continue;
        try {
            const region = new Intl.Locale(tag.trim()).region;
            if (region && /^[A-Z]{2}$/.test(region)) return region;
        } catch {
            // Ignore malformed locale tags.
        }
    }
    return null;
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
