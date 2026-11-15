const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');
const { getSettingsRuntimeConfig, getRuntimeConfig, sendRuntimeConfig } = require('./runtimeConfig.cjs');
const { buildCsp } = require('./securityHeaders.cjs');

test('settings uses a development server locally and a same-origin artifact in production', () => {
    assert.equal(getSettingsRuntimeConfig({ isDev: true, env: {} }).settingsRemoteUrl, 'http://localhost:3003/remoteEntry.js');
    assert.equal(getSettingsRuntimeConfig({ env: {} }).settingsRemoteUrl, '/microfrontends/settings/remoteEntry.js');
    assert.equal(getRuntimeConfig({ env: {} }).authRemoteMode, 'published');
});

test('settings supports an explicit release URL or same-origin path and rejects executable URLs', () => {
    for (const url of ['https://cdn.example.com/settings/v2/remoteEntry.js', '/settings/remoteEntry.js']) {
        assert.equal(getSettingsRuntimeConfig({ env: { SETTINGS_REMOTE_URL: ` ${url} ` } }).settingsRemoteUrl, url);
    }
    for (const url of ['javascript:alert(1)', '//other.example.com/remoteEntry.js', 'data:text/javascript,alert(1)']) {
        assert.throws(() => getSettingsRuntimeConfig({ env: { SETTINGS_REMOTE_URL: url } }), /SETTINGS_REMOTE_URL/);
    }
});

test('settings CDN is allowed for remote scripts, styles, fonts and connections', () => {
    const csp = buildCsp({ isDev: false, settingsRemoteUrl: 'https://settings.example.com/remoteEntry.js' });
    const directives = Object.fromEntries(csp.split('; ').map((value) => {
        const [name, ...sources] = value.split(' ');
        return [name, sources];
    }));
    for (const name of ['script-src', 'style-src', 'font-src', 'connect-src']) {
        assert.ok(directives[name].includes('https://settings.example.com'));
    }
    assert.equal(directives['img-src'].includes('https://settings.example.com'), false);
});

test('uncached runtime config includes settings alongside the resolved auth release', async () => {
    const headers = {};
    const response = {
        setHeader: (name, value) => { headers[name] = value; },
        end(value) { this.body = value; },
    };
    const env = {
        AUTH_REMOTE_MODE: 'local',
        SETTINGS_REMOTE_URL: 'https://settings.example.com/v1/remoteEntry.js?tag=</script>',
    };
    await sendRuntimeConfig(response, { isDev: true, env });
    assert.equal(response.statusCode, 200);
    assert.equal(headers['Cache-Control'], 'no-store');
    assert.match(headers['Content-Type'], /^application\/javascript/);
    assert.equal(response.body.includes('</script>'), false);
    const context = vm.createContext({});
    vm.runInContext(response.body, context);
    assert.equal(context.__UNISON_CONFIG__.authRemoteUrl, 'http://localhost:3002/remoteEntry.js');
    assert.equal(context.__UNISON_CONFIG__.settingsRemoteUrl, env.SETTINGS_REMOTE_URL);
});

test('auth resolution failure keeps the settings configuration and signals the startup failure', async () => {
    const response = { setHeader() {}, end(value) { this.body = value; } };
    await sendRuntimeConfig(response, { env: {}, fetchImpl: async () => new Response(null, { status: 404 }) });
    assert.equal(response.statusCode, 503);
    const context = vm.createContext({});
    vm.runInContext(response.body, context);
    assert.equal(context.__UNISON_CONFIG__.authRemoteUrl, null);
    assert.equal(context.__UNISON_CONFIG__.settingsRemoteUrl, '/microfrontends/settings/remoteEntry.js');
});
