const {
    getAuthRemoteUrl, getAuthRemoteMode, getAuthLocalRemoteUrl, getAuthPublishedBaseUrl,
} = require('./loadEnv.cjs');

function getAuthRuntimeConfig(options = {}) {
    const mode = getAuthRemoteMode(options);
    const localUrl = mode !== 'published' ? getAuthLocalRemoteUrl(options) : undefined;
    const config = { authRemoteMode: mode };

    if (mode === 'local') {
        return { ...config, authRemoteUrl: localUrl, authLocalRemoteUrl: localUrl };
    }

    const configuredUrl = getAuthRemoteUrl(options);
    if (configuredUrl) {
        config.authRemoteUrl = configuredUrl;
    } else {
        config.authPublishedManifestUrl = `${getAuthPublishedBaseUrl(options)}/files/bdui/microfrontends/auth/latest.json`;
    }
    if (localUrl) config.authLocalRemoteUrl = localUrl;
    return config;
}

function withRequestTimeout(work, timeoutMs) {
    const controller = new AbortController();
    let timer;
    const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => {
            controller.abort();
            reject(new Error('Auth remote availability request timed out.'));
        }, timeoutMs);
    });
    return Promise.race([Promise.resolve().then(() => work(controller.signal)), timeout])
        .finally(() => clearTimeout(timer));
}

async function probeLocalAuthRemote(url, { fetchImpl = globalThis.fetch, timeoutMs = 500 } = {}) {
    try {
        const response = await withRequestTimeout((signal) => fetchImpl(url, {
            method: 'HEAD', signal, redirect: 'error', cache: 'no-store',
        }), timeoutMs);
        const type = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
        return response.ok && ['text/javascript', 'application/javascript', 'application/ecmascript', 'text/ecmascript', 'application/x-javascript'].includes(type);
    } catch {
        return false;
    }
}

async function resolvePublishedAuthRemote(config, options) {
    const { fetchImpl = globalThis.fetch, publishedTimeoutMs = 2500 } = options;
    const manifest = await withRequestTimeout(async (signal) => {
        const response = await fetchImpl(config.authPublishedManifestUrl, {
            method: 'GET', signal, cache: 'no-store', redirect: 'error',
        });
        if (!response.ok) throw new Error('Published auth manifest is unavailable.');
        return response.json();
    }, publishedTimeoutMs);
    if (manifest?.version !== 1) {
        throw new Error('Published auth manifest contains an unsupported schema version.');
    }
    const prefix = manifest?.prefix;
    if (typeof prefix !== 'string' || !/^bdui\/microfrontends\/auth\/releases\/[A-Za-z0-9][A-Za-z0-9._-]{0,127}\/$/.test(prefix) || prefix.includes('..')) {
        throw new Error('Published auth manifest contains an invalid release prefix.');
    }
    return `${getAuthPublishedBaseUrl(options)}/files/${prefix}remoteEntry.js`;
}

async function resolveAuthRuntimeConfig(options = {}) {
    const config = getAuthRuntimeConfig(options);
    const { probeLocal = probeLocalAuthRemote, fetchImpl = globalThis.fetch, localTimeoutMs = 500 } = options;
    if (config.authRemoteMode === 'auto') {
        let localAvailable = false;
        try {
            localAvailable = await probeLocal(config.authLocalRemoteUrl, { fetchImpl, timeoutMs: localTimeoutMs });
        } catch {
            // A failed local availability probe selects the published source.
        }
        if (localAvailable) return { ...config, authRemoteUrl: config.authLocalRemoteUrl };
    }
    if (config.authRemoteUrl) return config;
    return { ...config, authRemoteUrl: await resolvePublishedAuthRemote(config, options) };
}

function renderAuthRuntimeConfig(config) {
    const serialized = JSON.stringify(config).replace(/</g, '\\u003c');
    return `globalThis.__UNISON_CONFIG__ = ${serialized};\n`;
}

async function sendAuthRuntimeConfig(response, options = {}) {
    let config;
    try {
        config = await resolveAuthRuntimeConfig(options);
        response.statusCode = 200;
    } catch {
        // No previous release or bundled auth is substituted when publication is unavailable.
        config = { authRemoteUrl: null };
        response.statusCode = 503;
    }
    response.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    response.setHeader('Cache-Control', 'no-store');
    response.end(renderAuthRuntimeConfig(config));
}

module.exports = {
    getAuthRuntimeConfig, resolveAuthRuntimeConfig, probeLocalAuthRemote,
    renderAuthRuntimeConfig, sendAuthRuntimeConfig,
};
