const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

function loadEnv(rootDir, env = process.env) {
    const base = path.join(rootDir, '.env');
    const local = path.join(rootDir, '.env.local');
    const configuredEnv = {};
    for (const key of ['AUTH_REMOTE_MODE', 'AUTH_REMOTE_URL', 'AUTH_LOCAL_REMOTE_URL', 'SETTINGS_REMOTE_URL', 'PUBLIC_MEDIA_URL', 'PUBLIC_API_URL', 'NEXT_PUBLIC_API_URL', 'PUBLIC_CHAT_API_URL']) {
        if (env[key] !== undefined) configuredEnv[key] = env[key];
    }

    if (fs.existsSync(base)) {
        dotenv.config({ path: base, quiet: true, processEnv: env });
    }

    if (fs.existsSync(local)) {
        dotenv.config({ path: local, override: true, quiet: true, processEnv: env });
    }

    Object.assign(env, configuredEnv);
    return env;
}

function getPublicEnv(env = process.env) {
    const apiUrl = env.PUBLIC_API_URL || env.NEXT_PUBLIC_API_URL;
    return {
        PUBLIC_API_URL: apiUrl || 'http://localhost:4000',
        PUBLIC_CHAT_API_URL: env.PUBLIC_CHAT_API_URL || apiUrl || 'http://localhost:8080',
        PUBLIC_MEDIA_URL:
            env.PUBLIC_MEDIA_URL ||
            env.NEXT_PUBLIC_MEDIA_URL ||
            'http://localhost:8081',
    };
}

function getAuthRemoteUrl({ env = process.env } = {}) {
    const configured = env.AUTH_REMOTE_URL?.trim();
    if (!configured) {
        return undefined;
    }
    return validateAuthUrl(configured, 'AUTH_REMOTE_URL');
}

function validateAuthUrl(url, name, { absolute = false } = {}) {
    const parsed = new URL(url, 'http://unison.local');

    if (!['http:', 'https:'].includes(parsed.protocol) || url.startsWith('//') || (absolute && !/^https?:\/\//i.test(url))) {
        throw new Error(`${name} must be an HTTP(S) URL${absolute ? '.' : ' or a relative URL.'}`);
    }
    return url;
}

function getAuthRemoteMode({ isDev = false, env = process.env } = {}) {
    const mode = env.AUTH_REMOTE_MODE?.trim().toLowerCase() || (isDev ? 'auto' : 'published');
    if (!['auto', 'local', 'published'].includes(mode)) {
        throw new Error('AUTH_REMOTE_MODE must be auto, local, or published.');
    }
    return !isDev && mode === 'auto' ? 'published' : mode;
}

function getAuthLocalRemoteUrl({ env = process.env } = {}) {
    return validateAuthUrl(env.AUTH_LOCAL_REMOTE_URL?.trim() || 'http://localhost:3002/remoteEntry.js', 'AUTH_LOCAL_REMOTE_URL', { absolute: true });
}

function getAuthPublishedBaseUrl({ env = process.env } = {}) {
    const url = getPublicEnv(env).PUBLIC_MEDIA_URL.trim().replace(/\/+$/, '');
    validateAuthUrl(url, 'PUBLIC_MEDIA_URL', { absolute: true });
    const parsed = new URL(url);
    if (parsed.search || parsed.hash || parsed.username || parsed.password) {
        throw new Error('PUBLIC_MEDIA_URL must not contain credentials, a query, or a fragment.');
    }
    return url;
}

function resolveBundler() {
    const raw = process.env.USE_RSPACK;
    const value = raw?.trim().toLowerCase();

    if (value === undefined || value === '') {
        return 'rspack';
    }

    if (value === 'true' || value === '1' || value === 'yes' || value === 'on') {
        return 'rspack';
    }

    if (value === 'false' || value === '0' || value === 'no' || value === 'off') {
        return 'webpack';
    }

    throw new Error(
        `Invalid USE_RSPACK="${raw}". Use true (Rspack) or false (Webpack) in .env.local.`,
    );
}

module.exports = {
    loadEnv, getPublicEnv, getAuthRemoteUrl, getAuthRemoteMode, getAuthLocalRemoteUrl,
    getAuthPublishedBaseUrl, resolveBundler,
};
