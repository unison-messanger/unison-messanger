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

function buildCsp({ isDev, publicApiUrl, publicChatApiUrl, publicMediaUrl, authRemoteUrl, authLocalRemoteUrl, authPublishedManifestUrl }) {
    const connectSrc = ["'self'"];
    const apiOrigin = toOrigin(publicApiUrl);
    const chatOrigin = toOrigin(publicChatApiUrl);
    const chatWsOrigin = toWsOrigin(publicChatApiUrl);

    if (apiOrigin) {
        connectSrc.push(apiOrigin);
    }

    if (chatOrigin) {
        connectSrc.push(chatOrigin);
    }

    if (chatWsOrigin) {
        connectSrc.push(chatWsOrigin);
    }

    if (isDev) {
        connectSrc.push('http://localhost:*', 'ws://localhost:*', 'http://127.0.0.1:*', 'ws://127.0.0.1:*');
    }

    const scriptSrc = isDev ? ["'self'", "'unsafe-eval'", "'unsafe-inline'"] : ["'self'"];
    const styleSrc = ["'self'", "'unsafe-inline'"];
    const fontSrc = ["'self'"];
    const authOrigins = new Set([authRemoteUrl, authLocalRemoteUrl, authPublishedManifestUrl].map(toOrigin).filter(Boolean));
    for (const authOrigin of authOrigins) {
        scriptSrc.push(authOrigin);
        styleSrc.push(authOrigin);
        fontSrc.push(authOrigin);
        connectSrc.push(authOrigin);
    }
    const imgSrc = ["'self'", 'blob:', 'data:'];
    const mediaOrigin = toOrigin(publicMediaUrl);

    if (mediaOrigin) {
        imgSrc.push(mediaOrigin);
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
        'upgrade-insecure-requests',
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
