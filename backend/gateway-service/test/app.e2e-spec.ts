import {
	type handleUnaryCall,
	Server,
	ServerCredentials,
	type ServiceDefinition,
	status
} from '@grpc/grpc-js';
import { loadSync } from '@grpc/proto-loader';
import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { PROTO_PATHS } from '@unison-messanger/contracts';
import type {
	ChangeAccountRequest,
	ChangeAccountResponse,
	CheckAccessRequest,
	CheckAccessResponse,
	CreateReportRequest,
	CreateReportResponse
} from '@unison-messanger/contracts/gen/moderation/v1/moderation';
import type {
	CreateProfileRequest,
	DeleteProfileRequest,
	DeleteProfileResponse,
	GetUserRequest,
	ListContactsRequest,
	SearchUsersRequest,
	SetContactRequest,
	UserProfile
} from '@unison-messanger/contracts/gen/users';
import cookieParser from 'cookie-parser';
import type { Server as HttpServer } from 'node:http';
import request from 'supertest';

import { AppModule } from '../src/core/app.module';
import { getCorsConfig, getValidationPipeConfig } from '../src/core/config';
import type { ModerationHealthService } from '../src/modules/moderation/moderation.health';
import { GrpcExceptionFilter } from '../src/shared';

describe('Gateway HTTP and account access', () => {
	let app: INestApplication<HttpServer>;
	const grpc = new Server();
	const png = Buffer.from(
		'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
		'base64'
	);
	const adminOrigin = 'http://localhost:3011';
	const reports: CreateReportRequest[] = [];
	const profiles: CreateProfileRequest[] = [];
	let token: string;
	let admin: boolean;
	let authAvailable: boolean;
	let filteringAvailable: boolean;
	const contactWrites: SetContactRequest[] = [];
	const changes: string[] = [];
	let profileStatus: status;
	let profileRemoved: boolean;
	let accountStatus: 'active' | 'blocked' | 'deleted';
	let finalDeleteAvailable: boolean;

	beforeAll(async () => {
		const checkAccess: handleUnaryCall<
			CheckAccessRequest,
			CheckAccessResponse
		> = (call, done) => {
			if (!authAvailable) return done({ code: status.UNAVAILABLE });
			if (call.request.accessToken !== token)
				return done({ code: status.UNAUTHENTICATED });
			const candidates = call.request.candidates;
			const activeAccounts =
				candidates && filteringAvailable
					? {
							userIds: candidates.userIds.filter(
								(id) => id === 'active'
							)
						}
					: undefined;
			done(null, { userId: 'viewer', admin, activeAccounts });
		};
		const createReport: handleUnaryCall<
			CreateReportRequest,
			CreateReportResponse
		> = (call, done) => {
			reports.push(call.request);
			done(null, { id: 'report-id' });
		};
		const changeAccount: handleUnaryCall<
			ChangeAccountRequest,
			ChangeAccountResponse
		> = (call, done) => {
			const { userId, action, accessToken } = call.request;
			changes.push(`${action}:${userId}`);
			if (accessToken !== token || !admin || userId === 'protected') {
				return done({ code: status.PERMISSION_DENIED });
			}
			if (userId !== 'target' || accountStatus === 'deleted') {
				return done({ code: status.NOT_FOUND });
			}
			if (action === 'delete' && !finalDeleteAvailable) {
				return done({ code: status.UNAVAILABLE });
			}
			accountStatus = action === 'block' ? 'blocked' : 'deleted';
			done(null, {});
		};
		const deleteProfile: handleUnaryCall<
			DeleteProfileRequest,
			DeleteProfileResponse
		> = (call, done) => {
			changes.push(`profile:${call.request.userId}`);
			if (profileStatus !== status.OK)
				return done({ code: profileStatus });
			if (profileRemoved) return done({ code: status.NOT_FOUND });
			profileRemoved = true;
			done(null, { ok: true });
		};
		const createProfile: handleUnaryCall<
			CreateProfileRequest,
			Partial<UserProfile>
		> = (call, done) => {
			profiles.push(call.request);
			const { userId: id, username, displayName } = call.request;
			done(null, { id, username, displayName });
		};
		const inactive = [{ id: 'blocked' }, { id: 'deleted' }];
		const getUser: handleUnaryCall<GetUserRequest, Partial<UserProfile>> = (
			call,
			done
		) => done(null, { id: call.request.userId });
		const searchUsers: handleUnaryCall<
			SearchUsersRequest,
			{ items: Partial<UserProfile>[] }
		> = (_call, done) =>
			done(null, { items: [...inactive, { id: 'active' }] });
		const listContacts: handleUnaryCall<
			ListContactsRequest,
			{ items: Partial<UserProfile>[]; nextCursor: string }
		> = (call, done) =>
			done(
				null,
				call.request.cursor
					? { items: [{ id: 'active' }], nextCursor: '' }
					: { items: inactive, nextCursor: 'deleted' }
			);
		const setContact: handleUnaryCall<
			SetContactRequest,
			{ contact?: Partial<UserProfile> }
		> = (call, done) => {
			contactWrites.push(call.request);
			done(null, { contact: { id: call.request.contactUserId } });
		};
		const definition = loadSync([
			PROTO_PATHS.MODERATION,
			PROTO_PATHS.USERS
		]);
		grpc.addService(
			definition['users.v1.UsersService'] as ServiceDefinition,
			{
				createProfile,
				deleteProfile,
				getUser,
				searchUsers,
				listContacts,
				setContact
			}
		);
		grpc.addService(
			definition['moderation.v1.ModerationService'] as ServiceDefinition,
			{
				checkAccess,
				changeAccount,
				createReport
			}
		);
		const port = await new Promise<number>((resolve, reject) => {
			grpc.bindAsync(
				'127.0.0.1:0',
				ServerCredentials.createInsecure(),
				(error, port) => (error ? reject(error) : resolve(port))
			);
		});
		const config = new ConfigService({
			AUTH_GRPC_URL: '127.0.0.1:' + port,
			USERS_GRPC_URL: '127.0.0.1:' + port,
			USERS_HTTP_URL: 'http://users.test',
			LAYOUT_GRPC_URL: '127.0.0.1:' + port,
			HTTP_CORS: adminOrigin,
			JWT_SECRET: 'gateway-e2e-only',
			CHAT_HTTP_URL: 'http://chat.test',
			MEDIA_HTTP_URL: 'http://media.test',
			TANKER_HTTP_URL: 'http://tanker.test',
			LAYOUT_HTTP_URL: 'http://layout.test',
			NOTIFICATION_HTTP_URL: 'http://notification.test'
		});
		const module = await Test.createTestingModule({ imports: [AppModule] })
			.overrideProvider(ConfigService)
			.useValue(config)
			.compile();
		app = module.createNestApplication();
		app.use(cookieParser('gateway-e2e-only'));
		app.enableCors(getCorsConfig(config));
		app.useGlobalPipes(new ValidationPipe(getValidationPipeConfig()));
		app.useGlobalFilters(new GrpcExceptionFilter());
		await app.init();
		// The role in a signed token may be stale. Auth determines current access.
		token = app.get(JwtService).sign({ userId: 'viewer', admin: true });
	});

	beforeEach(() => {
		admin = false;
		authAvailable = true;
		filteringAvailable = true;
		contactWrites.length = 0;
		changes.length = 0;
		profileStatus = status.OK;
		profileRemoved = false;
		accountStatus = 'active';
		finalDeleteAvailable = true;
		reports.length = 0;
		profiles.length = 0;
	});

	afterEach(() => jest.restoreAllMocks());
	afterAll(async () => {
		await app?.close();
		grpc.forceShutdown();
	});

	it('serves public gateway health without credentials', async () => {
		const result = await request(app.getHttpServer())
			.get('/health')
			.expect(200);
		const body = result.body as { status: string; timestamp: string };
		expect(body.status).toBe('ok');
		expect(Date.parse(body.timestamp)).toBeGreaterThan(0);
	});

	it.each(['/admin/me', '/admin/health', '/admin/accounts', '/users/me'])(
		'requires authentication on %s',
		async (path) => {
			await request(app.getHttpServer()).get(path).expect(401);
		}
	);

	it('filters inactive profiles before applying the requested search limit', async () => {
		await request(app.getHttpServer())
			.get('/users/search?q=profile&limit=1')
			.auth(token, { type: 'bearer' })
			.expect('Cache-Control', 'no-store')
			.expect(200, { items: [{ id: 'active', avatars: [] }] });
		await request(app.getHttpServer())
			.get('/users/active')
			.auth(token, { type: 'bearer' })
			.expect(200, { id: 'active', avatars: [] });
	});

	it('keeps the pagination cursor even if all contacts on a page are inactive', async () => {
		await request(app.getHttpServer())
			.get('/users/me/contacts')
			.auth(token, { type: 'bearer' })
			.expect(200, { items: [], nextCursor: 'deleted' });
		await request(app.getHttpServer())
			.get('/users/me/contacts?cursor=deleted')
			.auth(token, { type: 'bearer' })
			.expect(200, {
				items: [{ id: 'active', avatars: [] }],
				nextCursor: ''
			});
	});

	it.each(['blocked', 'deleted'])(
		'hides the %s user by ID and prevents adding them',
		async (id) => {
			await request(app.getHttpServer())
				.get('/users/' + id)
				.auth(token, { type: 'bearer' })
				.expect(404);
			await request(app.getHttpServer())
				.put('/users/me/contacts/' + id)
				.auth(token, { type: 'bearer' })
				.expect(404);
			expect(contactWrites).toHaveLength(0);
		}
	);

	it('does not expose profiles when the access service lacks account filtering', async () => {
		filteringAvailable = false;
		await request(app.getHttpServer())
			.get('/users/search?q=profile')
			.auth(token, { type: 'bearer' })
			.expect(503);
		await request(app.getHttpServer())
			.get('/users/viewer')
			.auth(token, { type: 'bearer' })
			.expect(200);
	});

	it('rejects refresh without a session cookie before calling Auth', async () => {
		await request(app.getHttpServer()).post('/auth/refresh').expect(401);
	});

	it('rejects invalid avatar bytes before creating a profile', async () => {
		await request(app.getHttpServer())
			.post('/users/me')
			.auth(token, { type: 'bearer' })
			.field('username', 'viewer')
			.field('displayName', 'Viewer')
			.attach('file', Buffer.from('not an image'), 'a.png')
			.expect(400);
		expect(profiles).toHaveLength(0);
	});

	it('keeps the newly created profile if the optional avatar upload fails', async () => {
		const upload = jest
			.spyOn(globalThis, 'fetch')
			.mockResolvedValueOnce(
				Response.json({ message: 'Unavailable' }, { status: 503 })
			);
		const profile = { username: 'viewer', displayName: 'Viewer' };
		await request(app.getHttpServer())
			.post('/users/me')
			.auth(token, { type: 'bearer' })
			.field('username', profile.username)
			.field('displayName', profile.displayName)
			.attach('file', png, 'a.png')
			.expect(201, {
				...profile,
				id: 'viewer',
				avatars: [],
				avatarUploadFailed: true
			});
		expect(profiles).toEqual([{ ...profile, userId: 'viewer' }]);
		expect(upload).toHaveBeenCalledWith(
			'http://users.test/avatars',
			expect.any(Object)
		);
	});

	it('preserves the service error when retrying an avatar upload separately', async () => {
		jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
			Response.json({ message: 'Unavailable' }, { status: 503 })
		);
		await request(app.getHttpServer())
			.post('/users/me/avatars')
			.auth(token, { type: 'bearer' })
			.attach('file', png, 'a.png')
			.expect(503);
		expect(profiles).toHaveLength(0);
	});

	const removeAccount = (id = 'target') =>
		request(app.getHttpServer())
			.delete('/admin/accounts/' + id)
			.auth(token, { type: 'bearer' });

	it('blocks before cleaning up the target profile and deleting the account', async () => {
		admin = true;
		await removeAccount().expect(204);
		expect(changes).toEqual([
			'block:target',
			'profile:target',
			'delete:target'
		]);
		expect(accountStatus).toBe('deleted');
	});

	it('rejects account deletion by a regular user before any changes', async () => {
		await removeAccount().expect(403);
		expect(changes).toEqual([]);
	});

	it.each([
		['protected', 403],
		['unknown', 404]
	] as const)(
		'never touches the profile of a %s account',
		async (id, expected) => {
			admin = true;
			await removeAccount(id).expect(expected);
			expect(changes).toEqual([`block:${id}`]);
		}
	);

	it.each([
		[status.UNAVAILABLE, 503],
		[status.ABORTED, 409],
		[status.PERMISSION_DENIED, 403]
	] as const)(
		'leaves a blocked account for retry after profile error %s',
		async (code, expected) => {
			admin = true;
			profileStatus = code;
			await removeAccount().expect(expected);
			expect(changes).toEqual(['block:target', 'profile:target']);
			expect(accountStatus).toBe('blocked');
			profileStatus = status.OK;
			await removeAccount().expect(204);
			expect(accountStatus).toBe('deleted');
		}
	);

	it('retries the final auth deletion when the profile is already gone', async () => {
		admin = true;
		finalDeleteAvailable = false;
		await removeAccount().expect(503);
		expect(profileRemoved).toBe(true);
		expect(accountStatus).toBe('blocked');
		finalDeleteAvailable = true;
		await removeAccount().expect(204);
		expect(accountStatus).toBe('deleted');
	});

	it('forbids account moderation for ordinary members', async () => {
		await request(app.getHttpServer())
			.patch('/admin/accounts/target')
			.auth(token, { type: 'bearer' })
			.send({ action: 'block' })
			.expect(403);
	});

	it('accepts a user report without sending unrelated message data to Auth', async () => {
		await request(app.getHttpServer())
			.post('/reports')
			.auth(token, { type: 'bearer' })
			.send({
				targetUserId: 'target',
				reason: 'spam',
				content: 'must not be forwarded'
			})
			.expect(201, { id: 'report-id' });
		expect(reports).toEqual([
			{ accessToken: token, targetUserId: 'target', reason: 'spam' }
		]);
	});

	it('validates a complaint before submitting it', async () => {
		await request(app.getHttpServer())
			.post('/reports')
			.auth(token, { type: 'bearer' })
			.send({ targetUserId: 'target', reason: 'invalid' })
			.expect(400);
		expect(reports).toHaveLength(0);
	});

	it('allows confirmed administrators from the configured panel origin', async () => {
		admin = true;
		await request(app.getHttpServer())
			.get('/admin/me')
			.set('Origin', adminOrigin)
			.auth(token, { type: 'bearer' })
			.expect('Access-Control-Allow-Origin', adminOrigin)
			.expect('Access-Control-Allow-Credentials', 'true')
			.expect(200, { id: 'viewer' });
	});

	it('never reports a healthy Auth service if the permission check is unavailable', async () => {
		admin = true;
		authAvailable = false;
		await request(app.getHttpServer())
			.get('/admin/health')
			.auth(token, { type: 'bearer' })
			.expect(503);
	});

	it('reports actual readiness and gateway process metrics to administrators', async () => {
		admin = true;
		const probe = jest
			.spyOn(globalThis, 'fetch')
			.mockRejectedValueOnce(new Error('Connection refused'))
			.mockResolvedValueOnce(Response.json({ status: 'not_ready' }))
			.mockResolvedValueOnce(new Response('<html>fallback</html>'))
			.mockResolvedValueOnce(
				Response.json({ status: 'ok' }, { status: 503 })
			)
			.mockResolvedValueOnce(Response.json({ status: 'ready' }))
			.mockResolvedValueOnce(
				Response.json({ status: 'not_ready' }, { status: 503 })
			);
		const result = await request(app.getHttpServer())
			.get('/admin/health')
			.auth(token, { type: 'bearer' })
			.expect('Cache-Control', 'no-store')
			.expect(200);
		expect(probe.mock.calls.map(([url]) => (url as URL).href)).toEqual([
			'http://users.test/health/ready',
			'http://chat.test/health/ready',
			'http://media.test/health',
			'http://tanker.test/health',
			'http://layout.test/health/ready',
			'http://notification.test/health/ready'
		]);
		const { gateway, services } = result.body as Awaited<
			ReturnType<ModerationHealthService['check']>
		>;
		expect(gateway.rssBytes).toBeGreaterThan(0);
		expect(gateway.eventLoopWindowMs).toBeGreaterThan(0);
		expect(gateway.eventLoopUtilization).toBeGreaterThanOrEqual(0);
		expect(gateway.eventLoopUtilization).toBeLessThanOrEqual(1);
		expect(
			services.map(({ service, status }) => [service, status])
		).toEqual([
			['gateway', 'ok'],
			['auth', 'ok'],
			['users', 'unavailable'],
			['chat', 'unavailable'],
			['media', 'unavailable'],
			['tanker', 'unavailable'],
			['layout', 'ok'],
			['notification', 'unavailable']
		]);
	});
});
