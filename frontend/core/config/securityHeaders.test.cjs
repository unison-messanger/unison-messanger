const assert = require('node:assert/strict');
const test = require('node:test');
const { buildCsp, getSecurityHeaders } = require('./securityHeaders.cjs');
const { getAuthRuntimeConfig } = require('./authRuntimeConfig.cjs');

function directives(csp) {
    return Object.fromEntries(csp.split('; ').map((directive) => {
        const [name, ...values] = directive.split(' ');
        return [name, values];
    }));
}

test('development keeps local HTTP scripts and connections usable in Safari', () => {
    const headers = getSecurityHeaders({
        isDev: true,
        publicApiUrl: 'http://localhost:4000',
        publicChatApiUrl: 'http://localhost:8080',
        authRemoteUrl: 'http://localhost:8081/files/auth/remoteEntry.js',
    });
    const policy = directives(headers['Content-Security-Policy']);
    assert.equal(Object.hasOwn(policy, 'upgrade-insecure-requests'), false);
    assert.equal(policy['script-src'].includes('http://localhost:8081'), true);
    assert.equal(policy['connect-src'].includes('http://localhost:4000'), true);
    assert.equal(policy['connect-src'].includes('http://localhost:8080'), true);
    assert.equal(policy['connect-src'].includes('ws://localhost:8080'), true);
});

test('production continues to upgrade insecure requests', () => {
    const policy = directives(getSecurityHeaders({ isDev: false })['Content-Security-Policy']);
    assert.deepEqual(policy['upgrade-insecure-requests'], []);
});

test('bundled fonts may load from data URLs without allowing inline script sources', () => {
    for (const isDev of [true, false]) {
        const policy = directives(buildCsp({ isDev }));
        assert.ok(policy['font-src'].includes('data:'));
        assert.ok(!policy['script-src'].includes('data:'));
        assert.ok(!policy['default-src'].includes('data:'));
    }
});

test('the public API origin permits HTTPS and WSS in production', () => {
    const policy = directives(buildCsp({ isDev: false, publicApiUrl: 'https://api.example.com' }));
    assert.deepEqual(policy['connect-src'], ["'self'", 'https://api.example.com', 'wss://api.example.com']);
    assert.equal(buildCsp({ isDev: false, publicApiUrl: 'https://api.example.com' }).includes('localhost'), false);
});

test('a separate chat origin permits HTTPS and WSS in production', () => {
    const policy = directives(buildCsp({
        isDev: false,
        publicApiUrl: 'https://api.example.com',
        publicChatApiUrl: 'https://chat.example.com',
    }));
    assert.deepEqual(policy['connect-src'], [
        "'self'", 'https://api.example.com', 'https://chat.example.com', 'wss://chat.example.com',
    ]);
});

test('public media permits fetching navigation icons into the page cache', () => {
    const policy = directives(buildCsp({
        isDev: false,
        publicMediaUrl: 'https://media.example.com/files/',
    }));
    assert.deepEqual(policy['connect-src'], ["'self'", 'https://media.example.com']);
    assert.deepEqual(policy['img-src'], ["'self'", 'blob:', 'data:', 'https://media.example.com']);
});

test('external auth only extends scripts, styles, fonts and connections with its origin', () => {
    const options = { isDev: false, authRemoteUrl: 'https://auth.example.com/releases/42/remoteEntry.js' };
    const actual = directives(buildCsp(options));
    const baseline = directives(buildCsp({ isDev: false }));
    const extended = ['script-src', 'style-src', 'font-src', 'connect-src'];
    for (const [name, values] of Object.entries(baseline)) {
        assert.deepEqual(actual[name], extended.includes(name) ? [...values, 'https://auth.example.com'] : values);
    }
    assert.deepEqual(actual['script-src'], ["'self'", 'https://auth.example.com']);
    assert.deepEqual(actual['object-src'], ["'none'"]);
});

test('local auth URLs use the existing self policy', () => {
    const baseline = buildCsp({ isDev: false });
    assert.equal(buildCsp({ isDev: false, authRemoteUrl: '/auth/remoteEntry.js' }), baseline);
    assert.equal(buildCsp({ isDev: false, authRemoteUrl: './auth/remoteEntry.js' }), baseline);
});

test('security headers include remote origin while preserving the existing protections', () => {
    const headers = getSecurityHeaders({ isDev: true, authRemoteUrl: 'http://localhost:3002/remoteEntry.js' });
    const policy = directives(headers['Content-Security-Policy']);
    for (const name of ['script-src', 'style-src', 'font-src', 'connect-src']) {
        assert.equal(policy[name].includes('http://localhost:3002'), true);
    }
    assert.equal(headers['X-Frame-Options'], 'DENY');
    assert.equal(headers['X-Content-Type-Options'], 'nosniff');
});

test('development auto allows both local and published origins for the same four directives', () => {
    const config = getAuthRuntimeConfig({ isDev: true, env: { PUBLIC_MEDIA_URL: 'https://media.example.com' } });
    const baseline = directives(buildCsp({ isDev: true }));
    const actual = directives(buildCsp({ isDev: true, ...config }));
    for (const [name, values] of Object.entries(baseline)) {
        assert.deepEqual(actual[name], ['script-src', 'style-src', 'font-src', 'connect-src'].includes(name)
            ? [...values, 'http://localhost:3002', 'https://media.example.com'] : values);
    }
});

test('production discovery allows the media origin without permitting a local auth source', () => {
    for (const env of [{ PUBLIC_MEDIA_URL: 'https://media.example.com' }, { AUTH_REMOTE_MODE: 'auto', PUBLIC_MEDIA_URL: 'https://media.example.com' }]) {
        const config = getAuthRuntimeConfig({ env });
        const actual = directives(buildCsp({ isDev: false, ...config }));
        assert.deepEqual(actual['script-src'], ["'self'", 'https://media.example.com']);
        assert.deepEqual(actual['font-src'], ["'self'", 'data:', 'https://media.example.com']);
        assert.equal(buildCsp({ isDev: false, ...config }).includes('localhost'), false);
    }
});

test('published mode disables the local origin and a fixed remote does not allow extra media origins', () => {
    const config = getAuthRuntimeConfig({ isDev: true, env: {
        AUTH_REMOTE_MODE: 'published', AUTH_REMOTE_URL: 'https://auth.example.com/release/remoteEntry.js',
    } });
    const actual = directives(buildCsp({ isDev: true, ...config }));
    assert.deepEqual(actual['script-src'], ["'self'", "'unsafe-eval'", "'unsafe-inline'", 'https://auth.example.com']);
    assert.equal(actual['font-src'].includes('http://localhost:3002'), false);
});
