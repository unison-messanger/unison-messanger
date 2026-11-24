import {
	type sendUnaryData,
	Server,
	ServerCredentials,
	type ServerUnaryCall,
	type ServiceDefinition
} from '@grpc/grpc-js';
import { loadSync } from '@grpc/proto-loader';
import {
	type ExecutionContext,
	type INestApplication,
	ValidationPipe
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { PROTO_PATHS } from '@unison-messanger/contracts';
import type {
	CreateProfileRequest,
	GetSettingsRequest,
	UpdateSettingsRequest,
	UploadAvatarRequest,
	UserProfile,
	UserSettings
} from '@unison-messanger/contracts/gen/users';
import type { Request } from 'express';
import type { Server as HttpServer } from 'node:http';
import request from 'supertest';

import { getValidationPipeConfig } from '../../core/config/validation-pipe.config';
import { JwtAuthGuard } from '../../shared/auth';
import { GrpcExceptionFilter } from '../../shared/filters/grpc-exception.filter';

import { UsersModule } from './users.module';

const userId = 'authenticated-user';
const pngHeader = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const profile: UserProfile = {
	id: userId,
	username: 'unison',
	displayName: 'Unison',
	bio: '',
	createdAt: '2026-11-24T00:00:00Z',
	updatedAt: '2026-11-24T00:00:00Z',
	avatars: []
};
const settings: UserSettings = {
	localeLanguage: 'SYSTEM',
	theme: 'SYSTEM',
	chatTheme: 'default',
	phone: 'EVERYBODY',
	lastSeen: 'EVERYBODY',
	profilePhotos: 'EVERYBODY',
	fontSize: 'SYSTEM',
	personalColorsProfile: 'none',
	personalColorsName: 'none'
};

describe('Users HTTP to gRPC integration', () => {
	let app: INestApplication<HttpServer>;
	let grpcServer: Server;
	const createProfile = jest.fn(
		(
			_call: ServerUnaryCall<CreateProfileRequest, UserProfile>,
			callback: sendUnaryData<UserProfile>
		) => callback(null, profile)
	);
	const uploadAvatar = jest.fn(
		(
			_call: ServerUnaryCall<UploadAvatarRequest, UserProfile>,
			callback: sendUnaryData<UserProfile>
		) => callback(null, profile)
	);
	const getSettings = jest.fn(
		(
			_call: ServerUnaryCall<GetSettingsRequest, UserSettings>,
			callback: sendUnaryData<UserSettings>
		) => callback(null, settings)
	);
	const updateSettings = jest.fn(
		(
			call: ServerUnaryCall<UpdateSettingsRequest, UserSettings>,
			callback: sendUnaryData<Partial<UserSettings>>
		) => {
			// Go omits empty scalar fields when encoding responses.
			callback(null, {
				...settings,
				theme: call.request.theme || undefined
			});
		}
	);

	beforeAll(async () => {
		grpcServer = new Server({
			'grpc.max_receive_message_length': 33 << 20
		});
		grpcServer.addService(
			loadSync(PROTO_PATHS.USERS)[
				'users.v1.UsersService'
			] as ServiceDefinition,
			{ createProfile, uploadAvatar, getSettings, updateSettings }
		);
		const port = await new Promise<number>((resolve, reject) => {
			grpcServer.bindAsync(
				'127.0.0.1:0',
				ServerCredentials.createInsecure(),
				(error, boundPort) =>
					error ? reject(error) : resolve(boundPort)
			);
		});

		const module = await Test.createTestingModule({
			imports: [UsersModule]
		})
			.overrideProvider(ConfigService)
			.useValue(
				new ConfigService({ USERS_GRPC_URL: `127.0.0.1:${port}` })
			)
			.overrideGuard(JwtAuthGuard)
			.useValue({
				canActivate: (context: ExecutionContext) => {
					context.switchToHttp().getRequest<Request>().user = {
						userId
					};
					return true;
				}
			})
			.compile();
		app = module.createNestApplication();
		app.useGlobalPipes(new ValidationPipe(getValidationPipeConfig()));
		app.useGlobalFilters(new GrpcExceptionFilter());
		await app.listen(0, '127.0.0.1');
	});

	afterAll(async () => {
		await app?.close();
		grpcServer?.forceShutdown();
	});

	beforeEach(() => jest.clearAllMocks());

	it('sends the initial multipart avatar after creating a profile', async () => {
		await request(app.getHttpServer())
			.post('/users/me')
			.field('username', profile.username)
			.field('displayName', profile.displayName)
			.attach('file', pngHeader, {
				filename: 'avatar.png',
				contentType: 'image/png'
			})
			.expect(201, profile);

		expect(createProfile.mock.calls[0][0].request).toEqual({
			userId,
			username: profile.username,
			displayName: profile.displayName
		});
		expect(uploadAvatar.mock.calls[0][0].request).toEqual({
			userId,
			content: pngHeader,
			filename: 'avatar.png',
			mimeType: 'image/png'
		});
	});

	it('rejects an invalid initial avatar before creating a profile', async () => {
		await request(app.getHttpServer())
			.post('/users/me')
			.field('username', profile.username)
			.field('displayName', profile.displayName)
			.attach('file', Buffer.from('invalid PNG'), {
				filename: 'avatar.png',
				contentType: 'image/png'
			})
			.expect(400);
		expect(createProfile).not.toHaveBeenCalled();
		expect(uploadAvatar).not.toHaveBeenCalled();
	});

	it('transports an avatar larger than the default gRPC message limit', async () => {
		const avatar = Buffer.alloc((4 << 20) + 1);
		pngHeader.copy(avatar);
		await request(app.getHttpServer())
			.post('/users/me/avatars')
			.attach('file', avatar, {
				filename: 'avatar.png',
				contentType: 'image/png'
			})
			.expect(201, profile);

		expect(uploadAvatar.mock.calls[0][0].request.content.length).toBe(
			avatar.length
		);
	});

	it('reads settings and keeps explicit empty strings in a partial update', async () => {
		await request(app.getHttpServer())
			.get('/users/me/settings')
			.expect(200, settings);
		expect(getSettings.mock.calls[0][0].request).toEqual({ userId });

		await request(app.getHttpServer())
			.patch('/users/me/settings')
			.send({ userId: 'other-user', theme: '' })
			.expect(200, { ...settings, theme: '' });
		expect(updateSettings.mock.calls[0][0].request).toEqual({
			userId,
			theme: ''
		});
	});

	it('rejects unknown privacy values before calling users-service', async () => {
		await request(app.getHttpServer())
			.patch('/users/me/settings')
			.send({ phone: 'unknown' })
			.expect(400);
		expect(updateSettings).not.toHaveBeenCalled();
	});
});
