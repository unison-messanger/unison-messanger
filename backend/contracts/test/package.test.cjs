const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } = require('node:fs');
const { createRequire } = require('node:module');
const { tmpdir } = require('node:os');
const path = require('node:path');
const test = require('node:test');
const protoLoader = require('@grpc/proto-loader');

const root = path.resolve(__dirname, '..');
const packageName = '@unison-messanger/contracts';

test('packed contracts support existing runtime and NodeNext TypeScript imports', () => {
  const temporary = realpathSync(mkdtempSync(path.join(tmpdir(), 'unison-contracts-')));

  try {
    execFileSync('npm', [
      'pack', '--ignore-scripts', '--pack-destination', temporary,
    ], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    const archives = readdirSync(temporary).filter((name) => name.endsWith('.tgz'));
    assert.equal(archives.length, 1);
    const consumer = path.join(temporary, 'consumer');
    const installed = path.join(consumer, 'node_modules', packageName);
    mkdirSync(installed, { recursive: true });
    execFileSync('tar', [
      '-xzf', path.join(temporary, archives[0]),
      '--strip-components=1', '-C', installed,
    ]);
    // Only dependencies come from the checkout; all contract files come from the tarball.
    symlinkSync(path.join(root, 'node_modules'), path.join(installed, 'node_modules'), 'dir');
    writeFileSync(path.join(consumer, 'package.json'), JSON.stringify({ private: true, type: 'commonjs' }));

    const consumerRequire = createRequire(path.join(consumer, 'consumer.cjs'));
    const contracts = consumerRequire(packageName);
    assert.equal(consumerRequire.resolve(packageName), path.join(installed, 'dist/src/index.js'));

    for (const [subpath, output] of [
      ['gen/auth', 'gen/ts/auth'],
      ['gen/users', 'gen/ts/users'],
      ['gen/layout/v1/layout', 'gen/ts/layout/v1/layout'],
      ['gen/media/v1/media', 'gen/ts/media/v1/media'],
      ['gen/events/auth/v1/events', 'gen/ts/events/auth/v1/events'],
    ]) {
      const resolved = consumerRequire.resolve(`${packageName}/${subpath}`);
      assert.equal(resolved, path.join(installed, 'dist', `${output}.js`));
      assert.ok(existsSync(path.join(installed, 'dist', `${output}.d.ts`)));
      assert.ok(consumerRequire(`${packageName}/${subpath}`));
    }

    const auth = consumerRequire(`${packageName}/gen/auth`);
    const users = consumerRequire(`${packageName}/gen/users`);
    const layout = consumerRequire(`${packageName}/gen/layout/v1/layout`);
    assert.equal(auth.AUTH_V1_PACKAGE_NAME, 'auth.v1');
    assert.equal(auth.AUTH_SERVICE_NAME, 'AuthService');
    assert.equal(typeof auth.AuthServiceControllerMethods, 'function');
    assert.equal(users.USERS_V1_PACKAGE_NAME, 'users.v1');
    assert.equal(users.USERS_SERVICE_NAME, 'UsersService');
    assert.equal(layout.LAYOUT_V1_PACKAGE_NAME, 'layout.v1');
    assert.equal(layout.LAYOUT_SERVICE_NAME, 'LayoutService');
    assert.equal(typeof layout.LayoutServiceControllerMethods, 'function');

    for (const name of ['AUTH', 'USERS', 'LAYOUT', 'MEDIA']) {
      assert.ok(existsSync(contracts.PROTO_PATHS[name]), `${name} proto is packed`);
      assert.ok(contracts.PROTO_PATHS[name].startsWith(`${installed}${path.sep}`));
    }
    const definitions = protoLoader.loadSync([
      contracts.PROTO_PATHS.AUTH, contracts.PROTO_PATHS.USERS, contracts.PROTO_PATHS.LAYOUT, contracts.PROTO_PATHS.MEDIA,
    ], { arrays: true });
    assert.equal(definitions['auth.v1.AuthService'].SendOtp.path, '/auth.v1.AuthService/SendOtp');
    assert.equal(definitions['auth.v1.AuthService'].VerifyOtp.path, '/auth.v1.AuthService/VerifyOtp');
    assert.equal(definitions['users.v1.UsersService'].GetUser.path, '/users.v1.UsersService/GetUser');
    assert.equal(definitions['users.v1.UsersService'].GetSettings.path, '/users.v1.UsersService/GetSettings');
    assert.equal(definitions['layout.v1.LayoutService'].GetLayout.path, '/layout.v1.LayoutService/GetLayout');
    assert.equal(definitions['media.v1.MediaService'].Upload.path, '/media.v1.MediaService/Upload');
    assert.equal(definitions['media.v1.MediaService'].Delete.path, '/media.v1.MediaService/Delete');

    const uploadAvatar = definitions['users.v1.UsersService'].UploadAvatar;
    assert.equal(uploadAvatar.path, '/users.v1.UsersService/UploadAvatar');
    const avatarUpload = {
      userId: 'user',
      content: Buffer.from([0xff, 0xd8, 0x00, 0xff, 0xd9]),
      filename: 'avatar.jpg',
      mimeType: 'image/jpeg',
    };
    assert.deepEqual(uploadAvatar.requestDeserialize(uploadAvatar.requestSerialize(avatarUpload)), avatarUpload);

    const updateSettings = definitions['users.v1.UsersService'].UpdateSettings;
    assert.equal(updateSettings.path, '/users.v1.UsersService/UpdateSettings');
    const partialSettings = { userId: 'user', phone: 'NOBODY', personalColorsName: '' };
    assert.deepEqual(updateSettings.requestDeserialize(updateSettings.requestSerialize(partialSettings)), partialSettings);

    const { responseSerialize, responseDeserialize } = definitions['users.v1.UsersService'].GetUser;
    const avatars = [
      { id: 'previous', url: '/previous.jpg' },
      { id: 'current', url: '/current.jpg' },
    ];
    const decodedProfile = responseDeserialize(responseSerialize({ avatars }));
    assert.deepEqual(decodedProfile.avatars, avatars);
    assert.deepEqual(responseDeserialize(responseSerialize({})).avatars, []);
    assert.ok(!definitions['users.v1.UserProfile'].type.field.some(({ name }) => name === 'avatar'));

    writeFileSync(path.join(consumer, 'consumer.ts'), `
import { PROTO_PATHS, type OtpRequestedEvent } from '${packageName}';
import { AuthServiceControllerMethods, type AuthServiceClient, type SendOtpRequest, type VerifyOtpResponse } from '${packageName}/gen/auth';
import { UsersServiceControllerMethods, type UsersServiceClient, type UpdateProfileRequest, type UpdateSettingsRequest, type UploadAvatarRequest, type UserProfile } from '${packageName}/gen/users';
import { LayoutServiceControllerMethods, Screen, type LayoutServiceClient, type GetLayoutRequest } from '${packageName}/gen/layout/v1/layout';
import * as events from '${packageName}/gen/events/auth/v1/events';
const otp: OtpRequestedEvent = { phone: '+79990000000', code: '123456' };
const send: SendOtpRequest = { region: 'RU', phone: otp.phone };
const update: UpdateProfileRequest = { userId: 'user', bio: '' };
const upload: UploadAvatarRequest = { userId: 'user', content: new Uint8Array([255, 216]), filename: 'avatar.jpg', mimeType: 'image/jpeg' };
const settings: UpdateSettingsRequest = { userId: 'user', phone: 'NOBODY' };
declare const auth: AuthServiceClient;
declare const users: UsersServiceClient;
declare const layout: LayoutServiceClient;
const layoutRequest: GetLayoutRequest = { screen: Screen.SCREEN_AUTH, locale: 'ru', schemaVersion: 1 };
declare const tokens: VerifyOtpResponse;
declare const profile: UserProfile;
auth.sendOtp(send);
users.updateProfile(update);
users.uploadAvatar(upload);
users.getSettings({ userId: 'user' });
users.updateSettings(settings);
layout.getLayout(layoutRequest);
void [PROTO_PATHS.AUTH, tokens.accessToken, profile.displayName, profile.avatars.at(-1)?.url, events];
void [AuthServiceControllerMethods, UsersServiceControllerMethods, LayoutServiceControllerMethods];
`);
    execFileSync(process.execPath, [
      require.resolve('typescript/bin/tsc'), '--noEmit', '--strict', '--skipLibCheck',
      '--module', 'NodeNext', '--moduleResolution', 'NodeNext', '--target', 'ES2022',
      'consumer.ts',
    ], { cwd: consumer, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

    const manifest = JSON.parse(readFileSync(path.join(installed, 'package.json'), 'utf8'));
    assert.equal(manifest.name, packageName);
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
});
