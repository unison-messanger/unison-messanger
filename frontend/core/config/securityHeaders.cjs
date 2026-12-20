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

function buildCsp({ isDev, publicApiUrl, publicChatApiUrl = publicApiUrl, publicMediaUrl, authRemoteUrl, authLocalRemoteUrl, authPublishedManifestUrl, settingsRemoteUrl }) {
    const connectSrc = new Set([
        "'self'", toOrigin(publicApiUrl), toOrigin(publicChatApiUrl), toWsOrigin(publicChatApiUrl),
    ].filter(Boolean));

    if (isDev) {
        for (const origin of ['http://localhost:*', 'ws://localhost:*', 'http://127.0.0.1:*', 'ws://127.0.0.1:*']) {
            connectSrc.add(origin);
        }
    }

    const scriptSrc = isDev ? ["'self'", "'unsafe-eval'", "'unsafe-inline'"] : ["'self'"];
    const styleSrc = ["'self'", "'unsafe-inline'"];
    // The UI kit bundles WOFF/WOFF2 subsets as data URLs in its stylesheet.
    const fontSrc = ["'self'", 'data:'];
    const remoteOrigins = new Set([authRemoteUrl, authLocalRemoteUrl, authPublishedManifestUrl, settingsRemoteUrl].map(toOrigin).filter(Boolean));
    for (const origin of remoteOrigins) {
        scriptSrc.push(origin);
        styleSrc.push(origin);
        fontSrc.push(origin);
        connectSrc.add(origin);
    }
    const imgSrc = ["'self'", 'blob:', 'data:'];
    const mediaOrigin = toOrigin(publicMediaUrl);

    if (mediaOrigin) {
        imgSrc.push(mediaOrigin);
        connectSrc.add(mediaOrigin);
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
        `connect-src ${[...connectSrc].join(' ')}`,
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
