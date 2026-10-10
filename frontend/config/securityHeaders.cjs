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

function buildCsp({ isDev, publicApiUrl, publicChatApiUrl, publicMediaUrl }) {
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
        "style-src 'self' 'unsafe-inline'",
        `img-src ${imgSrc.join(' ')}`,
        "font-src 'self'",
        `connect-src ${connectSrc.join(' ')}`,
        "media-src 'self' blob:",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'",
        'upgrade-insecure-requests',
    ].join('; ');
}

function getSecurityHeaders({ isDev, publicApiUrl, publicChatApiUrl, publicMediaUrl }) {
    const csp = buildCsp({ isDev, publicApiUrl, publicChatApiUrl, publicMediaUrl });

    return {
        'Content-Security-Policy': csp,
        'Referrer-Policy': 'no-referrer',
        'Permissions-Policy': 'camera=(), microphone=(self), geolocation=()',
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
    };
}

module.exports = { buildCsp, getSecurityHeaders };
