const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');
const { createSettingsRemotePromise } = require('./settingsFederation.cjs');

test('settings loads its own runtime URL and container independently from auth', async () => {
    let script;
    const auth = { get() {}, init() {} };
    const settings = { get() {}, init() {} };
    const context = vm.createContext({
        __UNISON_CONFIG__: {
            authRemoteUrl: 'https://auth.example.com/remoteEntry.js',
            settingsRemoteUrl: 'https://settings.example.com/releases/v1/remoteEntry.js',
        },
        unison_auth: auth,
        setTimeout, clearTimeout,
        document: {
            createElement: () => ({ remove() {} }),
            head: { appendChild: (element) => { script = element; } },
        },
    });
    const promise = vm.runInContext(createSettingsRemotePromise().slice('promise '.length), context);
    assert.equal(script.src, context.__UNISON_CONFIG__.settingsRemoteUrl);
    context.unison_settings = settings;
    script.onload();
    assert.equal(await promise, settings);
    assert.equal(context.unison_auth, auth);
});

test('missing settings configuration rejects without requesting auth or creating a script', async () => {
    const context = vm.createContext({ __UNISON_CONFIG__: { authRemoteUrl: '/auth/remoteEntry.js' } });
    await assert.rejects(vm.runInContext(createSettingsRemotePromise().slice('promise '.length), context), /Settings remote URL is missing/);
});
