const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('node:child_process');
const { once } = require('node:events');
const { mkdtempSync, readFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { createInterface } = require('node:readline');
const { promisify } = require('node:util');
const test = require('node:test');
const grpc = require('@grpc/grpc-js');
const protoLoader = require('@grpc/proto-loader');
const { PROTO_PATHS } = require('../dist/src');

const contractsRoot = path.resolve(__dirname, '..');
const layoutFixturesDir = path.join(contractsRoot, 'layouts/v1/examples');

async function startGoServer(t) {
  const temporary = mkdtempSync(path.join(tmpdir(), 'unison-interop-'));
  t.after(() => rmSync(temporary, { recursive: true, force: true }));
  const binary = path.join(temporary, process.platform === 'win32' ? 'auth-server.exe' : 'auth-server');
  execFileSync('go', ['build', '-o', binary, './test/fixtures/auth-server'], {
    cwd: contractsRoot,
    timeout: 120000,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const server = spawn(binary, [], {
    cwd: contractsRoot,
    env: { ...process.env, LAYOUT_FIXTURES_DIR: layoutFixturesDir },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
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
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.once('exit', (code) => reject(new Error(`Go fixture exited (${code}): ${errors}`)));
    lines.once('line', (line) => {
      try { resolve(JSON.parse(line).address); } catch (error) { reject(error); }
    });
  });
}

function createClient(t, protoPath, packageName, serviceName, address) {
  // Match the loader options used by the current NestJS gateway.
  const definition = protoLoader.loadSync(protoPath, {
    keepCase: false, longs: String, enums: String, defaults: true, oneofs: true,
  });
  const loaded = grpc.loadPackageDefinition(definition);
  const client = new loaded[packageName].v1[serviceName](address, grpc.credentials.createInsecure());
  t.after(() => client.close());
  return (method, request) => promisify(client[method].bind(client))(
    request, { deadline: Date.now() + 5000 },
  );
}

test('Node protobuf loader interoperates with generated Go services', { timeout: 180000 }, async (t) => {
  const address = await startGoServer(t);
  await t.test('auth methods preserve existing field names, defaults and error codes', async (t) => {
    const call = createClient(t, PROTO_PATHS.AUTH, 'auth', 'AuthService', address);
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

  await t.test('layout enum requests return typed localized oneof responses', async (t) => {
    const call = createClient(t, PROTO_PATHS.LAYOUT, 'layout', 'LayoutService', address);
    for (const { screen, requestedLocale, locale } of [
      { screen: 'auth', requestedLocale: 'EN-us', locale: 'en' },
      { screen: 'home', requestedLocale: 'ru-RU', locale: 'ru' },
      { screen: 'auth', requestedLocale: 'de-DE', locale: 'ru' },
      { screen: 'home', requestedLocale: 'en', locale: 'en' },
    ]) {
      const response = await call('getLayout', {
        screen: `SCREEN_${screen.toUpperCase()}`,
        locale: requestedLocale,
        schemaVersion: 1,
      });
      const canonical = JSON.parse(readFileSync(path.join(layoutFixturesDir, locale, `${screen}.json`), 'utf8'));
      // proto-loader exposes the protobuf oneof discriminator in addition to its typed branch.
      assert.deepEqual(response, { ...canonical, content: screen });
      if (screen === 'auth') {
        assert.equal(response.home, undefined);
        assert.equal(response.auth.phone.key, 'phone');
        assert.equal(response.auth.phone.submit.key, 'sendOtp');
        assert.equal(response.auth.countrySelect.key, 'country');
        assert.equal(response.auth.code.key, 'code');
        assert.equal(response.auth.code.back.key, 'editPhone');
        assert.equal(response.auth.code.resend.key, 'resendCode');
        assert.equal(response.auth.code.resend.countdownLabel.split('{seconds}').length, 2);
        assert.deepEqual(response.auth.brand.image, {
          light: 'http://localhost:8081/files/bdui/logo/unison-logo-light.svg',
          dark: 'http://localhost:8081/files/bdui/logo/unison-logo-dark.svg',
        });
      } else {
        assert.equal(response.auth, undefined);
        const { items } = response.home.bottomNavigation;
        assert.deepEqual(items.map((item) => [item.id, item.link]), [
          ['contacts', '/contacts'], ['calls', '/calls'], ['chats', '/'], ['settings', '/settings'],
        ]);
        for (const item of items) {
          assert.deepEqual(item.image, {
            light: `http://localhost:8081/files/bdui/bottom-sheet/${item.id}-light.svg`,
            dark: `http://localhost:8081/files/bdui/bottom-sheet/${item.id}-dark.svg`,
          });
          assert.deepEqual(item.label.color, { light: '#111111', dark: '#FFFFFF' });
          assert.notEqual(item.label.value, '');
        }
      }
    }
  });

  await t.test('layout fixture rejects unsupported schemas and invalid screens', async (t) => {
    const call = createClient(t, PROTO_PATHS.LAYOUT, 'layout', 'LayoutService', address);
    for (const request of [
      { screen: 'SCREEN_AUTH', schemaVersion: 2 },
      { screen: 'SCREEN_AUTH' },
      { screen: 'SCREEN_UNSPECIFIED', schemaVersion: 1 },
      { screen: 99, schemaVersion: 1 },
    ]) {
      await assert.rejects(call('getLayout', { locale: 'ru', ...request }), {
        code: grpc.status.INVALID_ARGUMENT,
      });
    }
  });
});
