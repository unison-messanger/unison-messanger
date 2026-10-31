const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createStaticServer } = require('./index.cjs');

test('auth static server keeps entry fresh and serves only existing remote assets', async (t) => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'unison-auth-server-'));
    await fs.mkdir(path.join(directory, 'assets'));
    await fs.writeFile(path.join(directory, 'remoteEntry.js'), 'window.unison_auth = {};');
    await fs.writeFile(path.join(directory, 'assets/login.123456ab.js'), 'export {};');
    await fs.writeFile(path.join(directory, 'assets/login.123456ab.css'), '.auth {}');
    const server = createStaticServer({ distDir: directory });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    t.after(async () => {
        await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
        await fs.rm(directory, { recursive: true, force: true });
    });
    const origin = `http://127.0.0.1:${server.address().port}`;

    const entry = await fetch(`${origin}/remoteEntry.js?release=2`);
    assert.equal(entry.status, 200);
    assert.equal(entry.headers.get('cache-control'), 'no-store');
    assert.match(entry.headers.get('content-type'), /^text\/javascript/);
    assert.equal(entry.headers.get('access-control-allow-origin'), '*');
    assert.equal(entry.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(await entry.text(), 'window.unison_auth = {};');

    for (const [extension, mime] of [['js', 'text/javascript'], ['css', 'text/css']]) {
        const asset = await fetch(`${origin}/assets/login.123456ab.${extension}`, { method: 'HEAD' });
        assert.equal(asset.status, 200);
        assert.equal(asset.headers.get('cache-control'), 'public, max-age=31536000, immutable');
        assert.match(asset.headers.get('content-type'), new RegExp(`^${mime}`));
        assert.equal(await asset.text(), '');
    }
    for (const resource of ['/missing.js', '/missing.css', '/nested/route', '/..%2fpackage.json']) {
        const missing = await fetch(`${origin}${resource}`);
        assert.equal(missing.status, 404);
        assert.equal(missing.headers.get('cache-control'), 'no-store');
        assert.equal(await missing.text(), '');
    }
    const preflight = await fetch(`${origin}/remoteEntry.js`, { method: 'OPTIONS' });
    assert.equal(preflight.status, 204);
    const unsupported = await fetch(`${origin}/remoteEntry.js`, { method: 'POST' });
    assert.equal(unsupported.status, 405);
});
