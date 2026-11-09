const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { setTimeout: delay } = require('node:timers/promises');
const test = require('node:test');

async function listen(server) {
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    return server.address().port;
}

async function close(server) {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
}

function upstream(name) {
    return http.createServer(async (request, response) => {
        let size = 0;
        for await (const chunk of request) size += chunk.length;
        response.setHeader('Content-Type', 'application/json');
        response.setHeader('Access-Control-Allow-Origin', 'http://localhost:3000');
        if (request.url === '/auth/refresh') {
            response.setHeader('Set-Cookie', 'refreshToken=renewed; HttpOnly; Path=/; SameSite=Lax');
        }
        response.statusCode = request.url === '/users/missing' ? 404 : 200;
        response.end(JSON.stringify({ upstream: name, url: request.url, method: request.method, headers: request.headers, size }));
    });
}

test('the public Nginx endpoint routes HTTP, uploads and authenticated WebSockets', { timeout: 20000 }, async (t) => {
    const gateway = upstream('gateway');
    const chat = upstream('chat');
    const sockets = new Set();
    let upgradeHeaders;
    chat.on('upgrade', (request, socket) => {
        upgradeHeaders = request.headers;
        sockets.add(socket);
        socket.on('close', () => sockets.delete(socket));
        const accept = createHash('sha1')
            .update(`${request.headers['sec-websocket-key']}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64');
        socket.write([
            'HTTP/1.1 101 Switching Protocols', 'Upgrade: websocket', 'Connection: Upgrade',
            `Sec-WebSocket-Accept: ${accept}`, 'Sec-WebSocket-Protocol: bearer', '', '',
        ].join('\r\n'));
        let received = Buffer.alloc(0);
        socket.on('data', (chunk) => {
            received = Buffer.concat([received, chunk]);
            if (received.length < 10) return;
            const message = Buffer.from(received.subarray(6, 10));
            for (let index = 0; index < message.length; index++) message[index] ^= received[2 + index];
            assert.equal(message.toString(), 'ping');
            socket.write(Buffer.concat([Buffer.from([0x81, 4]), Buffer.from('pong')]));
        });
    });
    t.after(async () => {
        for (const socket of sockets) socket.destroy();
        await Promise.all([close(gateway), close(chat)]);
    });

    const gatewayPort = await listen(gateway);
    const chatPort = await listen(chat);
    const reservation = http.createServer();
    const proxyPort = await listen(reservation);
    await close(reservation);

    const child = spawn(process.execPath, [path.join(__dirname, 'start.cjs')], {
        env: {
            ...process.env, API_PROXY_PORT: String(proxyPort),
            GATEWAY_UPSTREAM: `127.0.0.1:${gatewayPort}`, CHAT_UPSTREAM: `127.0.0.1:${chatPort}`,
        },
        stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    child.stdout.on('data', (chunk) => { output += chunk; });
    child.stderr.on('data', (chunk) => { output += chunk; });
    const exited = new Promise((resolve) => child.on('exit', resolve));
    t.after(async () => {
        child.kill('SIGTERM');
        await exited;
    });
    const base = `http://127.0.0.1:${proxyPort}`;
    let ready = false;
    for (let attempt = 0; attempt < 100; attempt++) {
        if (child.exitCode !== null) break;
        try {
            const response = await fetch(`${base}/health/live`, { signal: AbortSignal.timeout(200) });
            await response.text();
            if (response.ok) { ready = true; break; }
        } catch { /* Wait for the Nginx listener. */ }
        await delay(30);
    }
    assert.equal(ready, true, output);

    await t.test('gateway routes preserve the path, query, credentials, CORS and status', async () => {
        for (const route of ['/auth/otp/send', '/users/me', '/bdui/layout/home?locale=en-US&schemaVersion=1', '/docs', '/openapi.yaml', '/health/ready', '/users/missing']) {
            const response = await fetch(`${base}${route}`, {
                headers: { Authorization: 'Bearer access-token', Cookie: 'refreshToken=original', Origin: 'http://localhost:3000' },
            });
            assert.equal(response.status, route === '/users/missing' ? 404 : 200);
            assert.equal(response.headers.get('Access-Control-Allow-Origin'), 'http://localhost:3000');
            const body = await response.json();
            assert.equal(body.upstream, 'gateway');
            assert.equal(body.url, route);
            assert.equal(body.headers.authorization, 'Bearer access-token');
            assert.equal(body.headers.cookie, 'refreshToken=original');
            assert.equal(body.headers.host, `127.0.0.1:${proxyPort}`);
            assert.equal(body.headers['x-forwarded-proto'], 'http');
            assert.equal(body.headers['x-forwarded-for'], '127.0.0.1');
        }
        const response = await fetch(`${base}/auth/refresh`, { method: 'POST' });
        assert.equal(response.headers.get('set-cookie'), 'refreshToken=renewed; HttpOnly; Path=/; SameSite=Lax');
        await response.text();
    });

    await t.test('chat history, attachments and preflight go straight to chat', async () => {
        for (const [route, method] of [
            ['/v1/rooms', 'GET'], ['/v1/rooms/room-1/messages?cursor=a%2Fb&limit=50', 'GET'],
            ['/v1/rooms/room-1/attachments/file-1?download=1', 'GET'], ['/v1/rooms', 'OPTIONS'],
        ]) {
            const response = await fetch(`${base}${route}`, { method, headers: { Authorization: 'Bearer chat-token' } });
            const body = await response.json();
            assert.equal(body.upstream, 'chat');
            assert.equal(body.url, route);
            assert.equal(body.method, method);
            assert.equal(body.headers.authorization, 'Bearer chat-token');
        }
    });

    await t.test('multipart uploads larger than the Nginx default 1 MiB reach chat intact', async () => {
        const form = new FormData();
        form.append('file', new Blob([Buffer.alloc(2 * 1024 * 1024, 42)]), 'photo.png');
        form.append('kind', 'image');
        const response = await fetch(`${base}/v1/rooms/room-1/media`, {
            method: 'POST', headers: { Authorization: 'Bearer upload-token' }, body: form,
        });
        assert.equal(response.status, 200);
        const body = await response.json();
        assert.equal(body.upstream, 'chat');
        assert.equal(body.headers.authorization, 'Bearer upload-token');
        assert.match(body.headers['content-type'], /^multipart\/form-data; boundary=/);
        assert.ok(body.size > 2 * 1024 * 1024);
    });

    await t.test('WebSocket upgrades preserve bearer subprotocols and exchange frames both ways', async () => {
        await new Promise((resolve, reject) => {
            const request = http.request(`${base}/ws`, {
                headers: {
                    Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13',
                    'Sec-WebSocket-Key': Buffer.alloc(16, 1).toString('base64'),
                    'Sec-WebSocket-Protocol': 'bearer, test-token', Origin: 'http://localhost:3000',
                },
            });
            request.on('error', reject);
            request.on('response', (response) => reject(new Error(`Expected upgrade, got ${response.statusCode}`)));
            request.on('upgrade', (response, socket) => {
                sockets.add(socket);
                socket.on('close', () => sockets.delete(socket));
                socket.on('error', reject);
                assert.equal(response.statusCode, 101);
                assert.equal(response.headers['sec-websocket-protocol'], 'bearer');
                const timer = setTimeout(() => { socket.destroy(); reject(new Error('WebSocket frame timed out')); }, 3000);
                let received = Buffer.alloc(0);
                socket.on('data', (chunk) => {
                    received = Buffer.concat([received, chunk]);
                    if (received.length < 6) return;
                    clearTimeout(timer);
                    assert.deepEqual(received, Buffer.concat([Buffer.from([0x81, 4]), Buffer.from('pong')]));
                    socket.destroy();
                    resolve();
                });
                const mask = Buffer.from([1, 2, 3, 4]);
                const payload = Buffer.from('ping');
                for (let index = 0; index < payload.length; index++) payload[index] ^= mask[index];
                socket.write(Buffer.concat([Buffer.from([0x81, 0x84]), mask, payload]));
            });
            request.end();
        });
        assert.equal(upgradeHeaders['sec-websocket-protocol'], 'bearer, test-token');
        assert.equal(upgradeHeaders.origin, 'http://localhost:3000');
    });
});
