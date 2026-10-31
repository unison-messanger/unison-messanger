const fs = require('fs');
const http = require('http');
const path = require('path');
const { loadEnv, getPublicEnv } = require('../config/loadEnv.cjs');
const { getSecurityHeaders } = require('../config/securityHeaders.cjs');
const { getAuthRuntimeConfig, sendAuthRuntimeConfig } = require('../config/authRuntimeConfig.cjs');
const { resolveCountryCode } = require('./geoCountry.cjs');

const rootDir = path.resolve(__dirname, '..');
loadEnv(rootDir);

const MIME_TYPES = {
    '.css': 'text/css; charset=utf-8',
    '.gif': 'image/gif',
    '.html': 'text/html; charset=utf-8',
    '.ico': 'image/x-icon',
    '.jpeg': 'image/jpeg',
    '.jpg': 'image/jpeg',
    '.js': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.map': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.txt': 'text/plain; charset=utf-8',
    '.webp': 'image/webp',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
};

const MOBILE_UA_RE = /Android|iPhone|iPad|iPod|Mobile|webOS|BlackBerry|IEMobile|Opera Mini/i;
const TARGET_COOKIE = 'unison-app-target';

function parseCookies(header) {
    const cookies = {};

    if (!header) {
        return cookies;
    }

    for (const part of header.split(';')) {
        const [rawKey, ...rawValue] = part.split('=');
        const key = rawKey?.trim();

        if (!key) {
            continue;
        }

        cookies[key] = decodeURIComponent(rawValue.join('=').trim());
    }

    return cookies;
}

function resolveTarget(request, url) {
    const forced = process.env.APP_TARGET;
    if (forced === 'desktop' || forced === 'mobile') {
        return forced;
    }

    const queryTarget = url.searchParams.get('app');
    if (queryTarget === 'desktop' || queryTarget === 'mobile') {
        return queryTarget;
    }

    const cookies = parseCookies(request.headers.cookie);
    if (cookies[TARGET_COOKIE] === 'desktop' || cookies[TARGET_COOKIE] === 'mobile') {
        return cookies[TARGET_COOKIE];
    }

    const ua = request.headers['user-agent'] || '';
    return MOBILE_UA_RE.test(ua) ? 'mobile' : 'desktop';
}

function sendJson(response, statusCode, payload) {
    response.statusCode = statusCode;
    response.setHeader('Content-Type', 'application/json; charset=utf-8');
    response.setHeader('Cache-Control', 'no-store');
    response.end(JSON.stringify(payload));
}

function applyHeaders(response, headers) {
    for (const [key, value] of Object.entries(headers)) {
        response.setHeader(key, value);
    }
}

function safeJoin(root, requestPath) {
    const decoded = decodeURIComponent(requestPath.split('?')[0]);
    const normalized = path.normalize(decoded).replace(/^(\.\.[/\\])+/, '');
    const filePath = path.join(root, normalized);
    const relative = path.relative(root, filePath);

    if (relative.startsWith('..') || path.isAbsolute(relative)) {
        return null;
    }

    return filePath;
}

function exists(filePath) {
    try {
        return fs.statSync(filePath).isFile();
    } catch {
        return false;
    }
}

function getDistRoot(target) {
    const preferred = path.join(rootDir, 'dist', target);
    const fallback = path.join(rootDir, 'dist', target === 'mobile' ? 'desktop' : 'mobile');

    if (fs.existsSync(path.join(preferred, 'index.html'))) {
        return preferred;
    }

    if (fs.existsSync(path.join(fallback, 'index.html'))) {
        return fallback;
    }

    return preferred;
}

const publicEnv = getPublicEnv();
const authRuntimeConfig = getAuthRuntimeConfig();
const securityHeaders = getSecurityHeaders({
    isDev: false,
    publicApiUrl: publicEnv.PUBLIC_API_URL,
    publicChatApiUrl: publicEnv.PUBLIC_CHAT_API_URL,
    publicMediaUrl: publicEnv.PUBLIC_MEDIA_URL,
    ...authRuntimeConfig,
});

const server = http.createServer((request, response) => {
    applyHeaders(response, securityHeaders);

    const url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);

    if (request.method === 'GET' && url.pathname === '/runtime-config.js') {
        void sendAuthRuntimeConfig(response);
        return;
    }

    if (request.method === 'GET' && url.pathname === '/api/geo/country') {
        void resolveCountryCode(request)
            .then((countryCode) => sendJson(response, 200, { countryCode }))
            .catch(() => sendJson(response, 200, { countryCode: null }));
        return;
    }

    const target = resolveTarget(request, url);
    const distRoot = getDistRoot(target);
    const queryTarget = url.searchParams.get('app');

    if (queryTarget === 'desktop' || queryTarget === 'mobile') {
        response.setHeader(
            'Set-Cookie',
            `${TARGET_COOKIE}=${queryTarget}; Path=/; Max-Age=31536000; SameSite=Lax`,
        );
    }

    const requested = url.pathname === '/' ? '/index.html' : url.pathname;
    const filePath = safeJoin(distRoot, requested);
    const assetPath = filePath && exists(filePath) ? filePath : null;
    const indexPath = path.join(distRoot, 'index.html');
    const hasExtension = path.extname(url.pathname) !== '';

    if (!assetPath && hasExtension) {
        response.statusCode = 404;
        response.setHeader('Content-Type', 'text/plain; charset=utf-8');
        response.end('Not found');
        return;
    }

    const resolvedPath = assetPath || indexPath;

    if (!exists(resolvedPath)) {
        response.statusCode = 500;
        response.setHeader('Content-Type', 'text/plain; charset=utf-8');
        response.end(`Build for "${target}" is missing. Run npm run build first.`);
        return;
    }

    const ext = path.extname(resolvedPath);
    response.statusCode = 200;
    response.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
    fs.createReadStream(resolvedPath).pipe(response);
});

const port = Number(process.env.PORT) || 3000;
const host = process.env.HOST || '0.0.0.0';

server.listen(port, host, () => {
    console.log(`Unison server listening on http://${host}:${port}`);
});
