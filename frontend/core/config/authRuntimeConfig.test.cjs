const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { loadEnv, getAuthRemoteUrl, getAuthLocalRemoteUrl, getPublicEnv } = require('./loadEnv.cjs');
const {
    getAuthRuntimeConfig, resolveAuthRuntimeConfig, probeLocalAuthRemote,
    renderAuthRuntimeConfig, sendAuthRuntimeConfig,
} = require('./authRuntimeConfig.cjs');

const manifestUrl = 'http://localhost:8081/files/bdui/microfrontends/auth/latest.json';
const releasePrefix = 'bdui/microfrontends/auth/releases/20261101T120000Z-abcdef123456/';
const releaseUrl = `http://localhost:8081/files/${releasePrefix}remoteEntry.js`;

function responseRecorder() {
    const headers = {};
    return {
        headers,
        setHeader(name, value) { headers[name] = value; },
        end(value) { this.body = value; },
    };
}

test('development defaults to local discovery with the published manifest as fallback', () => {
    assert.deepEqual(getAuthRuntimeConfig({ isDev: true, env: {} }), {
        authRemoteMode: 'auto',
        authPublishedManifestUrl: manifestUrl,
        authLocalRemoteUrl: 'http://localhost:3002/remoteEntry.js',
    });
});

test('production defaults to the latest published manifest without a local candidate', () => {
    for (const env of [{}, { AUTH_REMOTE_MODE: 'auto' }]) {
        assert.deepEqual(getAuthRuntimeConfig({ env }), {
            authRemoteMode: 'published', authPublishedManifestUrl: manifestUrl,
        });
    }
});

test('a live local endpoint is selected without fetching the publication manifest', async () => {
    let probes = 0;
    const config = await resolveAuthRuntimeConfig({
        isDev: true, env: { AUTH_LOCAL_REMOTE_URL: 'http://127.0.0.1:3102/remoteEntry.js' },
        probeLocal: async (url, options) => {
            probes++;
            assert.equal(url, 'http://127.0.0.1:3102/remoteEntry.js');
            assert.equal(options.timeoutMs, 500);
            return true;
        },
        fetchImpl: async () => { throw new Error('publication must not be requested'); },
    });
    assert.equal(probes, 1);
    assert.equal(config.authRemoteUrl, 'http://127.0.0.1:3102/remoteEntry.js');
});

test('an unavailable local endpoint selects the latest immutable published URL', async () => {
    const config = await resolveAuthRuntimeConfig({
        isDev: true, env: {}, probeLocal: async () => false,
        fetchImpl: async (url, options) => {
            assert.equal(url, manifestUrl);
            assert.equal(options.method, 'GET');
            assert.equal(options.cache, 'no-store');
            assert.equal(options.redirect, 'error');
            return Response.json({ version: 1, prefix: releasePrefix, remoteUrl: 'https://untrusted.example/remoteEntry.js' });
        },
    });
    assert.equal(config.authRemoteUrl, releaseUrl);
});

test('local availability and latest release are reevaluated on every runtime request', async () => {
    let localAvailable = false;
    const options = {
        isDev: true, env: {}, probeLocal: async () => localAvailable,
        fetchImpl: async () => Response.json({ version: 1, prefix: releasePrefix }),
    };
    assert.equal((await resolveAuthRuntimeConfig(options)).authRemoteUrl, releaseUrl);
    localAvailable = true;
    assert.equal((await resolveAuthRuntimeConfig(options)).authRemoteUrl, 'http://localhost:3002/remoteEntry.js');
    localAvailable = false;
    assert.equal((await resolveAuthRuntimeConfig(options)).authRemoteUrl, releaseUrl);
});

test('local mode disables fallback and publication discovery', async () => {
    let probes = 0;
    let fetches = 0;
    const config = await resolveAuthRuntimeConfig({
        env: { AUTH_REMOTE_MODE: 'local' },
        probeLocal: async () => { probes++; return false; },
        fetchImpl: async () => { fetches++; throw new Error('local mode must not fetch'); },
    });
    assert.equal(probes, 0);
    assert.equal(fetches, 0);
    assert.equal(config.authRemoteUrl, 'http://localhost:3002/remoteEntry.js');
    assert.equal(config.authPublishedManifestUrl, undefined);
});

test('published mode and production auto skip local discovery', async () => {
    for (const options of [
        { isDev: true, env: { AUTH_REMOTE_MODE: 'published' } },
        { env: {} },
        { env: { AUTH_REMOTE_MODE: 'auto' } },
    ]) {
        let probes = 0;
        const config = await resolveAuthRuntimeConfig({
            ...options,
            probeLocal: async () => { probes++; return false; },
            fetchImpl: async () => Response.json({ version: 1, prefix: releasePrefix }),
        });
        assert.equal(config.authRemoteUrl, releaseUrl);
        assert.equal(probes, 0);
        assert.equal(config.authLocalRemoteUrl, undefined);
    }
});

test('an explicit fixed remote URL bypasses publication discovery and is preserved as auto fallback', async () => {
    const env = { AUTH_REMOTE_URL: ' https://auth.example.com/v2/remoteEntry.js ' };
    const options = {
        env, fetchImpl: async () => { throw new Error('fixed release must not fetch a manifest'); },
    };
    assert.equal((await resolveAuthRuntimeConfig(options)).authRemoteUrl, 'https://auth.example.com/v2/remoteEntry.js');
    assert.equal((await resolveAuthRuntimeConfig({ ...options, isDev: true, probeLocal: async () => false })).authRemoteUrl, 'https://auth.example.com/v2/remoteEntry.js');
    env.AUTH_REMOTE_URL = '/auth/v3/remoteEntry.js';
    assert.equal((await resolveAuthRuntimeConfig(options)).authRemoteUrl, '/auth/v3/remoteEntry.js');
});

test('publication URLs are built from the configured media origin and validated version prefix', async () => {
    const config = await resolveAuthRuntimeConfig({
        env: { PUBLIC_MEDIA_URL: 'https://media.example.com/proxy/' },
        fetchImpl: async (url) => {
            assert.equal(url, 'https://media.example.com/proxy/files/bdui/microfrontends/auth/latest.json');
            return Response.json({ version: 1, prefix: releasePrefix, remoteUrl: 'https://other.example/app.js' });
        },
    });
    assert.equal(config.authRemoteUrl, `https://media.example.com/proxy/files/${releasePrefix}remoteEntry.js`);
    for (const prefix of [undefined, '//other.example/', 'chats/private/', 'bdui/microfrontends/auth/releases/x/../', 'bdui/microfrontends/auth/releases/x/nested/', 'bdui/microfrontends/auth/releases/x%2f/', `bdui/microfrontends/auth/releases/${'x'.repeat(129)}/`]) {
        await assert.rejects(resolveAuthRuntimeConfig({
            env: {}, fetchImpl: async () => Response.json({ version: 1, prefix }),
        }), /invalid release prefix/);
    }
});

test('publication discovery rejects missing and unsupported manifest versions', async () => {
    for (const version of [undefined, 0, 2, '1']) {
        await assert.rejects(resolveAuthRuntimeConfig({
            env: {}, fetchImpl: async () => Response.json({ version, prefix: releasePrefix }),
        }), /unsupported schema version/);
    }
});

test('external public API and auth settings override env files while local files still override base defaults', (t) => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'unison-auth-env-'));
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
    fs.writeFileSync(path.join(directory, '.env'), [
        'PUBLIC_API_URL=https://base-api.example', 'AUTH_REMOTE_MODE=published', 'AUTH_REMOTE_URL=https://base.example/remoteEntry.js',
        'PUBLIC_CHAT_API_URL=https://base-chat.example',
        'AUTH_LOCAL_REMOTE_URL=http://localhost:3002/remoteEntry.js', 'PUBLIC_MEDIA_URL=https://base-media.example',
    ].join('\n'));
    fs.writeFileSync(path.join(directory, '.env.local'), [
        'PUBLIC_API_URL=https://local-api.example', 'AUTH_REMOTE_MODE=auto', 'AUTH_REMOTE_URL=https://local.example/remoteEntry.js',
        'PUBLIC_CHAT_API_URL=https://local-chat.example',
        'AUTH_LOCAL_REMOTE_URL=http://localhost:3003/remoteEntry.js', 'PUBLIC_MEDIA_URL=https://local-media.example',
    ].join('\n'));
    const external = {
        PUBLIC_API_URL: 'https://external-api.example',
        PUBLIC_CHAT_API_URL: 'https://external-chat.example',
        AUTH_REMOTE_MODE: 'published', AUTH_REMOTE_URL: 'https://external.example/remoteEntry.js',
        AUTH_LOCAL_REMOTE_URL: 'http://localhost:4002/remoteEntry.js', PUBLIC_MEDIA_URL: 'https://external-media.example',
    };
    assert.deepEqual(loadEnv(directory, { ...external }), external);
    assert.equal(loadEnv(directory, {}).AUTH_REMOTE_URL, 'https://local.example/remoteEntry.js');
    assert.equal(loadEnv(directory, {}).PUBLIC_CHAT_API_URL, 'https://local-chat.example');
});

test('local probe accepts only a successful JavaScript HEAD response', async () => {
    for (const type of ['text/javascript; charset=utf-8', 'application/javascript', 'TEXT/JAVASCRIPT']) {
        assert.equal(await probeLocalAuthRemote('http://localhost:3002/remoteEntry.js', {
            fetchImpl: async (url, options) => {
                assert.equal(url, 'http://localhost:3002/remoteEntry.js');
                assert.equal(options.method, 'HEAD');
                assert.equal(options.cache, 'no-store');
                return new Response(null, { headers: { 'Content-Type': type } });
            },
        }), true);
    }
    for (const response of [
        new Response(null, { status: 404, headers: { 'Content-Type': 'text/javascript' } }),
        new Response(null, { headers: { 'Content-Type': 'text/html' } }),
        new Response(null),
    ]) {
        assert.equal(await probeLocalAuthRemote('http://localhost:3002/remoteEntry.js', {
            fetchImpl: async () => response,
        }), false);
    }
    assert.equal(await probeLocalAuthRemote('http://localhost:3002/remoteEntry.js', {
        fetchImpl: async () => { throw new Error('connection refused'); },
    }), false);
});

test('a stalled local probe is aborted and falls back within its deadline', async () => {
    let localSignal;
    const config = await resolveAuthRuntimeConfig({
        isDev: true, env: {}, localTimeoutMs: 5,
        fetchImpl: async (_url, options) => {
            if (options.method === 'HEAD') {
                localSignal = options.signal;
                return new Promise(() => {});
            }
            return Response.json({ version: 1, prefix: releasePrefix });
        },
    });
    assert.equal(localSignal.aborted, true);
    assert.equal(config.authRemoteUrl, releaseUrl);
});

test('a stalled published request is aborted and never selects a stale release', async () => {
    let signal;
    await assert.rejects(resolveAuthRuntimeConfig({
        env: {}, publishedTimeoutMs: 5,
        fetchImpl: async (_url, options) => { signal = options.signal; return new Promise(() => {}); },
    }), /timed out/);
    assert.equal(signal.aborted, true);
});

test('remote settings reject invalid modes, executable URLs and relative local endpoints', () => {
    assert.equal(getAuthRemoteUrl({ env: { AUTH_REMOTE_URL: './auth/remoteEntry.js' } }), './auth/remoteEntry.js');
    assert.throws(() => getAuthRemoteUrl({ env: { AUTH_REMOTE_URL: 'javascript:alert(1)' } }), /HTTP\(S\)/);
    assert.throws(() => getAuthRemoteUrl({ env: { AUTH_REMOTE_URL: '//auth.example.com/remoteEntry.js' } }), /HTTP\(S\)/);
    assert.throws(() => getAuthLocalRemoteUrl({ env: { AUTH_LOCAL_REMOTE_URL: '/auth/remoteEntry.js' } }), /HTTP\(S\)/);
    assert.throws(() => getAuthRuntimeConfig({ env: { AUTH_REMOTE_MODE: 'fallback' } }), /AUTH_REMOTE_MODE/);
});

test('runtime JavaScript serializes the selected URL as data', () => {
    const config = { authRemoteUrl: 'https://auth.example.com/remoteEntry.js?tag=</script>' };
    const context = vm.createContext({});
    const script = renderAuthRuntimeConfig(config);
    assert.equal(script.includes('</script>'), false);
    vm.runInContext(script, context);
    assert.equal(context.__UNISON_CONFIG__.authRemoteUrl, config.authRemoteUrl);
});

test('runtime config response resolves discovery and remains uncached JavaScript', async () => {
    const response = responseRecorder();
    await sendAuthRuntimeConfig(response, { env: {}, fetchImpl: async () => Response.json({ version: 1, prefix: releasePrefix }) });
    assert.equal(response.statusCode, 200);
    assert.equal(response.headers['Content-Type'], 'application/javascript; charset=utf-8');
    assert.equal(response.headers['Cache-Control'], 'no-store');
    assert.equal(response.body.includes(releaseUrl), true);
});

test('publication failures return a failed runtime response without an old or bundled fallback', async () => {
    const response = responseRecorder();
    await sendAuthRuntimeConfig(response, { env: {}, fetchImpl: async () => new Response(null, { status: 404 }) });
    assert.equal(response.statusCode, 503);
    assert.equal(response.headers['Cache-Control'], 'no-store');
    assert.equal(response.body, 'globalThis.__UNISON_CONFIG__ = {"authRemoteUrl":null};\n');
});

test('public environment defaults to direct services and supports shared and split API URLs', () => {
    assert.deepEqual(getPublicEnv({}), {
        PUBLIC_API_URL: 'http://localhost:4000',
        PUBLIC_CHAT_API_URL: 'http://localhost:8080',
        PUBLIC_MEDIA_URL: 'http://localhost:8081',
    });
    assert.deepEqual(getPublicEnv({ PUBLIC_API_URL: 'https://api.example.com' }), {
        PUBLIC_API_URL: 'https://api.example.com',
        PUBLIC_CHAT_API_URL: 'https://api.example.com',
        PUBLIC_MEDIA_URL: 'http://localhost:8081',
    });
    assert.deepEqual(getPublicEnv({
        NEXT_PUBLIC_API_URL: 'https://gateway.example.com',
        PUBLIC_CHAT_API_URL: 'https://chat.example.com',
    }), {
        PUBLIC_API_URL: 'https://gateway.example.com',
        PUBLIC_CHAT_API_URL: 'https://chat.example.com',
        PUBLIC_MEDIA_URL: 'http://localhost:8081',
    });
});
