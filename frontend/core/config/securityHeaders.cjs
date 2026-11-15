function toOrigin(url) {
    if (!url) {
        return null;
    }

    try {
        return new URL(url).origin;
    } catch {
        return null;
    }
}

function toWsOrigin(url) {
    const origin = toOrigin(url);

    if (!origin) {
        return null;
    }

    return origin.replace(/^http/, 'ws');
}

function buildCsp({ isDev, publicApiUrl, publicMediaUrl, authRemoteUrl, authLocalRemoteUrl, authPublishedManifestUrl, settingsRemoteUrl }) {
    const connectSrc = ["'self'"];
    const apiOrigin = toOrigin(publicApiUrl);
    const apiWsOrigin = toWsOrigin(publicApiUrl);

    if (apiOrigin) {
        connectSrc.push(apiOrigin);
    }

    if (apiWsOrigin) {
        connectSrc.push(apiWsOrigin);
    }

    if (isDev) {
        connectSrc.push('http://localhost:*', 'ws://localhost:*', 'http://127.0.0.1:*', 'ws://127.0.0.1:*');
    }

    const scriptSrc = isDev ? ["'self'", "'unsafe-eval'", "'unsafe-inline'"] : ["'self'"];
    const styleSrc = ["'self'", "'unsafe-inline'"];
    const fontSrc = ["'self'"];
    const remoteOrigins = new Set([authRemoteUrl, authLocalRemoteUrl, authPublishedManifestUrl, settingsRemoteUrl].map(toOrigin).filter(Boolean));
    for (const origin of remoteOrigins) {
        scriptSrc.push(origin);
        styleSrc.push(origin);
        fontSrc.push(origin);
        connectSrc.push(origin);
    }
    const imgSrc = ["'self'", 'blob:', 'data:'];
    const mediaOrigin = toOrigin(publicMediaUrl);

    if (mediaOrigin) {
        imgSrc.push(mediaOrigin);
        if (!connectSrc.includes(mediaOrigin)) {
            connectSrc.push(mediaOrigin);
        }
    }

    if (isDev) {
        imgSrc.push('http://localhost:*', 'https://localhost:*');
    }

    return [
        "default-src 'self'",
        `script-src ${scriptSrc.join(' ')}`,
        `style-src ${styleSrc.join(' ')}`,
        `img-src ${imgSrc.join(' ')}`,
        `font-src ${fontSrc.join(' ')}`,
        `connect-src ${connectSrc.join(' ')}`,
        "media-src 'self' blob:",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'",
        // Safari upgrades localhost too, but development services only speak HTTP.
        ...(isDev ? [] : ['upgrade-insecure-requests']),
    ].join('; ');
}

function getSecurityHeaders(options) {
    const csp = buildCsp(options);

    return {
        'Content-Security-Policy': csp,
        'Referrer-Policy': 'no-referrer',
        'Permissions-Policy': 'camera=(), microphone=(self), geolocation=()',
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
    };
}

module.exports = { buildCsp, getSecurityHeaders };
