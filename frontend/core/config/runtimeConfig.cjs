const { getAuthRuntimeConfig, resolveAuthRuntimeConfig, renderAuthRuntimeConfig } = require('./authRuntimeConfig.cjs');

function getSettingsRuntimeConfig({ isDev = false, env = process.env } = {}) {
    const url = env.SETTINGS_REMOTE_URL?.trim()
        || (isDev ? 'http://localhost:3003/remoteEntry.js' : '/microfrontends/settings/remoteEntry.js');
    const parsed = new URL(url, 'http://unison.local');
    if (!['http:', 'https:'].includes(parsed.protocol) || url.startsWith('//')) {
        throw new Error('SETTINGS_REMOTE_URL must be an HTTP(S) URL or a relative URL.');
    }
    return { settingsRemoteUrl: url };
}

function getRuntimeConfig(options = {}) {
    return { ...getAuthRuntimeConfig(options), ...getSettingsRuntimeConfig(options) };
}

async function sendRuntimeConfig(response, options = {}) {
    let auth;
    try {
        auth = await resolveAuthRuntimeConfig(options);
        response.statusCode = 200;
    } catch {
        auth = { authRemoteUrl: null };
        response.statusCode = 503;
    }
    response.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    response.setHeader('Cache-Control', 'no-store');
    response.end(renderAuthRuntimeConfig({ ...auth, ...getSettingsRuntimeConfig(options) }));
}

module.exports = { getSettingsRuntimeConfig, getRuntimeConfig, sendRuntimeConfig };
