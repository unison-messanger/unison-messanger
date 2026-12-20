// Run with test-edge.sh in a disposable container. Only the upstreams are simulated.
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { once } = require('node:events');
const http = require('node:http');
const { after, before, test } = require('node:test');
const paths = require('/iconPaths.json');

const app = 'https://stream.test';
const admin = 'https://admin.stream.test';
const servers = [];
const ports = { gateway: 4000, chat: 8080, media: 8081, web: 3000, 'admin-web': 3011 };

before(async () => {
    for (const [name, port] of Object.entries(ports)) {
        const server = http.createServer(async (req, res) => {
            if (name === 'media' && req.url.startsWith('/files/bdui/')) {
                if (req.url.endsWith('?published')) return res.end('published');
                res.statusCode = req.url.endsWith('?unavailable') ? 503 : 404;
                return res.end('missing');
            }
            let size = 0;
            for await (const chunk of req) size += chunk.length;
            res.end(JSON.stringify({ name, size, method: req.method, url: req.url, headers: req.headers }));
        });
        if (name === 'chat') server.on('upgrade', websocket);
        servers.push(server);
        server.listen(port, '0.0.0.0');
        await once(server, 'listening');
    }
});

after(() => {
    for (const server of servers) {
        server.close();
        server.closeAllConnections();
    }
});

test('HTTP redirects both hosts to HTTPS without losing the path or query', async () => {
    for (const site of [app, admin]) {
        const url = site + '/login?next=%2Fcontacts';
        const response = await fetch(url.replace('https:', 'http:'), { redirect: 'manual' });
        assert.equal(response.status, 308);
        assert.equal(response.headers.get('location'), url);
        await response.text();
    }
});

test('HTTPS separates the admin site, messenger, API, chat and media', async () => {
    for (const [site, expected, routes] of [
        [app, 'web', ['/', '/login', '/contacts', '/settings', '/chats/room', '/api/geo/country', '/runtime-config.js']],
        [admin, 'admin-web', ['/', '/assets/app.js']],
        [app, 'gateway', ['/admin/health', '/auth/refresh', '/users/me', '/reports', '/tanker/translations/core/ru',
            '/bdui/layout/home?locale=ru', '/health', '/docs', '/openapi.yaml']],
        [app, 'chat', ['/v1/rooms', '/v1/rooms/room/messages?cursor=a%2Fb']],
        [app, 'media', ['/files/avatars/photo.png']],
    ]) {
        for (const route of routes) {
            const response = await fetch(site + route, {
                headers: { Authorization: 'Bearer fixture', 'X-Forwarded-For': '192.0.2.1' },
            });
            assert.equal(response.status, 200, site + route);
            assert.equal(response.headers.get('strict-transport-security'), 'max-age=31536000');
            const { name, url, headers } = await response.json();
            assert.equal(name, expected, site + route);
            assert.equal(url, route);
            assert.equal(headers.authorization, 'Bearer fixture');
            assert.equal(headers['x-forwarded-host'], new URL(site).host);
            assert.equal(headers['x-forwarded-proto'], 'https');
            assert.equal(headers['x-forwarded-for'], '127.0.0.1');
        }
    }
});

test('uploads above the Nginx default limit reach chat without truncation', async () => {
    const body = Buffer.alloc(2 * 1024 * 1024, 42);
    const result = await fetch(app + '/v1/rooms/room/media', { method: 'POST', body });
    const { name, size, method } = await result.json();
    assert.deepEqual([name, size, method], ['chat', body.length, 'POST']);
});

test('microfrontends are local and missing scripts return 404', async () => {
    for (const name of ['auth', 'settings']) {
        const script = await fetch(app + '/microfrontends/' + name + '/remoteEntry.js');
        assert.equal((await script.text()).trim(), name);
        assert.match(script.headers.get('content-type'), /javascript/);
    }
    assert.equal((await fetch(app + '/microfrontends/missing.js')).status, 404);
});

test('only missing media objects fall back to the shipped light and dark icons', async () => {
    const base = app + '/files/bdui/icons/';
    assert.ok(Object.keys(paths).length > 0);
    for (const [name, data] of Object.entries(paths)) {
        for (const scheme of ['light', 'dark']) {
            const response = await fetch(base + name + '-' + scheme + '.svg');
            assert.equal(response.status, 200, name + '-' + scheme);
            assert.match(response.headers.get('content-type'), /image\/svg\+xml/);
            const svg = await response.text();
            assert.ok(svg.includes('d="' + data + '"'));
            assert.ok(svg.includes(scheme === 'light' ? '#222222' : '#ededed'));
        }
    }
    assert.equal(await (await fetch(base + 'search-dark.svg?published')).text(), 'published');
    assert.equal((await fetch(base + 'search-dark.svg?unavailable')).status, 503);
    assert.equal((await fetch(base + 'unknown.svg')).status, 404);
});

function websocket(req, socket) {
    assert.equal(req.url, '/ws');
    assert.equal(req.headers['sec-websocket-protocol'].replaceAll(' ', ''), 'bearer,fixture');
    const accept = createHash('sha1')
        .update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    socket.write([
        'HTTP/1.1 101 Switching Protocols', 'Upgrade: websocket', 'Connection: Upgrade',
        'Sec-WebSocket-Accept: ' + accept, 'Sec-WebSocket-Protocol: bearer', '', '',
    ].join('\r\n'));
    let frame = Buffer.alloc(0);
    socket.on('data', chunk => {
        if (socket.writableEnded) return;
        frame = Buffer.concat([frame, chunk]);
        if (frame.length < 10) return;
        const payload = Buffer.from(frame.subarray(6, 10));
        for (let i = 0; i < payload.length; i++) payload[i] ^= frame[2 + i];
        assert.equal(payload.toString(), 'ping');
        socket.end(Buffer.concat([Buffer.from([0x81, 4]), Buffer.from('pong'), Buffer.from([0x88, 0])]));
    });
}

test('WSS upgrades with a bearer subprotocol and exchanges frames', { timeout: 5000 }, async () => {
    const socket = new WebSocket('wss://stream.test/ws', ['bearer', 'fixture']);
    await once(socket, 'open');
    assert.equal(socket.protocol, 'bearer');
    socket.send('ping');
    const [message] = await once(socket, 'message');
    assert.equal(message.data, 'pong');
});
