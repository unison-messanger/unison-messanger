const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { createBundlerConfig } = require('./createBundlerConfig.cjs');
const { getAuthRuntimeConfig } = require('./authRuntimeConfig.cjs');

for (const bundler of ['rspack', 'webpack']) {
    test(`${bundler} host uses built-in federation and a runtime-configured auth remote`, () => {
        const config = createBundlerConfig({ bundler, target: 'desktop', mode: 'production', rootDir: path.resolve(__dirname, '..') });
        const plugin = config.plugins.find((entry) => entry.constructor.name.startsWith('ModuleFederationPlugin'));
        assert.equal(plugin.constructor.name, bundler === 'rspack' ? 'ModuleFederationPluginV1' : 'ModuleFederationPlugin');
        const federation = plugin._options || plugin.options;
        assert.equal(federation.name, 'unison_core_desktop');
        assert.equal(config.output.uniqueName, 'unison-core-desktop');
        assert.equal(config.output.publicPath, '/');
        assert.match(federation.remotes.auth, /^promise /);
        assert.match(federation.remotes.auth, /__UNISON_CONFIG__/);
        assert.equal(federation.remotes.auth.includes('localhost:3002'), false);
        assert.match(federation.remotes.settings, /^promise /);
        assert.match(federation.remotes.settings, /settingsRemoteUrl/);
        assert.match(federation.remotes.settings, /unison_settings/);
        assert.equal(federation.remotes.settings.includes('localhost:3003'), false);
        assert.equal(federation.shared['@unison-messanger/ui-kit'], undefined);
    });
}

test('development serves the asynchronously resolved uncached runtime config', async () => {
    const previousMode = process.env.AUTH_REMOTE_MODE;
    process.env.AUTH_REMOTE_MODE = 'local';
    try {
        const config = createBundlerConfig({ bundler: 'rspack', target: 'mobile', mode: 'development', rootDir: path.resolve(__dirname, '..') });
        const middlewares = config.devServer.setupMiddlewares([]);
        const runtime = middlewares.find((middleware) => middleware.path === '/runtime-config.js');
        const headers = {};
        let body;
        const response = {
            setHeader: (name, value) => { headers[name] = value; },
            end: (value) => { body = value; },
        };
        await runtime.middleware({}, response);
        assert.equal(headers['Cache-Control'], 'no-store');
        assert.match(headers['Content-Type'], /^application\/javascript/);
        assert.equal(body.includes(JSON.stringify(getAuthRuntimeConfig({ isDev: true }).authRemoteUrl)), true);
        assert.equal(config.output.uniqueName, 'unison-core-mobile');
    } finally {
        if (previousMode === undefined) delete process.env.AUTH_REMOTE_MODE;
        else process.env.AUTH_REMOTE_MODE = previousMode;
    }
});
