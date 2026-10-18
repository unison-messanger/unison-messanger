const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('node:child_process');
const { once } = require('node:events');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { createInterface } = require('node:readline');
const { promisify } = require('node:util');
const test = require('node:test');
const grpc = require('@grpc/grpc-js');
const protoLoader = require('@grpc/proto-loader');
const { PROTO_PATHS } = require('../dist/src');

test('TypeScript loader interoperates with the generated Go auth server', { timeout: 180000 }, async (t) => {
  const temporary = mkdtempSync(path.join(tmpdir(), 'unison-interop-'));
  t.after(() => rmSync(temporary, { recursive: true, force: true }));
  const binary = path.join(temporary, process.platform === 'win32' ? 'auth-server.exe' : 'auth-server');
  execFileSync('go', ['build', '-o', binary, './test/fixtures/auth-server'], {
    cwd: path.resolve(__dirname, '..'),
    timeout: 120000,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const server = spawn(binary, [], { stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(async () => {
    if (server.exitCode === null && server.signalCode === null) {
      const closed = once(server, 'close');
      server.kill();
      await closed;
    }
  });
  let errors = '';
  server.stderr.setEncoding('utf8').on('data', (data) => { errors += data; });
  const lines = createInterface({ input: server.stdout });
  t.after(() => lines.close());
  const address = await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.once('exit', (code) => reject(new Error(`Go fixture exited (${code}): ${errors}`)));
    lines.once('line', (line) => {
      try { resolve(JSON.parse(line).address); } catch (error) { reject(error); }
    });
  });
  // Match the loader options used by the current NestJS gateway.
  const definition = protoLoader.loadSync(PROTO_PATHS.AUTH, {
    keepCase: false, longs: String, enums: String, defaults: true, oneofs: true,
  });
  const { auth } = grpc.loadPackageDefinition(definition);
  const client = new auth.v1.AuthService(address, grpc.credentials.createInsecure());
  t.after(() => client.close());
  const call = (method, request) => promisify(client[method].bind(client))(
    request, { deadline: Date.now() + 5000 },
  );

  assert.deepEqual(await call('sendOtp', { region: 'RU', phone: '+79990000000' }), { ok: true });
  assert.deepEqual(await call('verifyOtp', { phone: '+79990000000', code: '012345' }), {
    accessToken: 'access', refreshToken: 'refresh',
  });
  assert.deepEqual(await call('refresh', { refreshToken: 'refresh' }), {
    accessToken: 'new-access', refreshToken: 'new-refresh',
  });
  assert.deepEqual(await call('logout', { accessToken: 'new-access', refreshToken: 'new-refresh' }), {
    ok: false,
  });
  await assert.rejects(call('verifyOtp', { phone: '+79990000000', code: 'wrong' }), {
    code: grpc.status.INVALID_ARGUMENT,
  });
});
