const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');
const { createAuthRemotePromise, getAuthSharedDependencies } = require('./authFederation.cjs');

function createRemote({ config = { authRemoteUrl: 'https://auth.example.com/remoteEntry.js' }, container, timeoutMs = 1000 } = {}) {
    let script;
    const context = vm.createContext({
        __UNISON_CONFIG__: config,
        unison_auth: container,
        setTimeout,
        clearTimeout,
        document: {
            createElement: () => ({ remove() { this.removed = true; } }),
            head: { appendChild: (element) => { script = element; } },
        },
    });
    const promise = vm.runInContext(createAuthRemotePromise({ timeoutMs }).slice('promise '.length), context);
    return { promise, context, get script() { return script; } };
}

test('generated standalone remote loads the runtime URL and returns the published container', async () => {
    const remote = createRemote();
    const container = { get() {}, init() {} };
    assert.equal(remote.script.src, 'https://auth.example.com/remoteEntry.js');
    remote.context.unison_auth = container;
    remote.script.onload();
    assert.equal(await remote.promise, container);
});

test('loader uses only the server-selected URL even when config includes a local candidate', async () => {
    const remote = createRemote({ config: {
        authRemoteUrl: 'https://media.example.com/files/bdui/microfrontends/auth/releases/v1/remoteEntry.js',
        authLocalRemoteUrl: 'http://localhost:3002/remoteEntry.js',
    } });
    assert.equal(remote.script.src, 'https://media.example.com/files/bdui/microfrontends/auth/releases/v1/remoteEntry.js');
    remote.context.unison_auth = { get() {}, init() {} };
    remote.script.onload();
    await remote.promise;
});

test('missing runtime config fails before creating a script', async () => {
    const remote = createRemote({ config: {} });
    await assert.rejects(remote.promise, /URL is missing/);
    assert.equal(remote.script, undefined);
});

test('script load errors reject and remove the failed script', async () => {
    const remote = createRemote();
    remote.script.onerror();
    await assert.rejects(remote.promise, /failed to load/);
    assert.equal(remote.script.removed, true);
});

test('script loading rejects after the timeout instead of leaving startup pending', async () => {
    const remote = createRemote({ timeoutMs: 10 });
    await assert.rejects(remote.promise, /timed out after 10 ms/);
    assert.equal(remote.script.removed, true);
});

test('a loaded script must expose the expected container API', async () => {
    const remote = createRemote();
    remote.context.unison_auth = { get() {} };
    remote.script.onload();
    await assert.rejects(remote.promise, /valid container/);
});

test('an existing valid container is reused and initialization failures propagate', async () => {
    const error = new Error('share scope mismatch');
    const container = { get() {}, init() { throw error; } };
    const remote = createRemote({ container });
    const result = await remote.promise;
    assert.equal(remote.script, undefined);
    assert.equal(result, container);
    assert.throws(() => result.init({}), (actual) => actual === error);
});

test('an invalid preexisting remote scope fails explicitly', async () => {
    const remote = createRemote({ container: {} });
    await assert.rejects(remote.promise, /valid container/);
    assert.equal(remote.script, undefined);
});

test('React and router are singleton shared dependencies, including explicit runtime subpaths', () => {
    const shared = getAuthSharedDependencies();
    assert.equal(shared.react.requiredVersion, '^19.2.4');
    assert.equal(shared['react-router'].requiredVersion, '^7.8.0');
    assert.equal(shared['react/jsx-runtime'].packageName, 'react');
    assert.equal(shared['react/jsx-dev-runtime'].packageName, 'react');
    assert.equal(shared['react-dom/client'].packageName, 'react-dom');
    assert.equal(Object.values(shared).every((dependency) => dependency.singleton), true);
    assert.equal(Object.values(shared).every((dependency) => dependency.strictVersion), true);
    assert.equal(shared['@unison-messanger/ui-kit'], undefined);
});
