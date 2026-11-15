import {
	type handleUnaryCall,
	Server,
	ServerCredentials,
	type ServiceDefinition,
	status
} from '@grpc/grpc-js';
import { loadSync } from '@grpc/proto-loader';
import type { INestApplication } from '@nestjs/common';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Test } from '@nestjs/testing';
import { PROTO_PATHS } from '@unison-messanger/contracts';
import {
	type GetLayoutRequest,
	type GetLayoutResponse,
	Screen
} from '@unison-messanger/contracts/gen/layout/v1/layout';
import { readFileSync } from 'node:fs';
import type { Server as HttpServer } from 'node:http';
import { join } from 'node:path';
import request from 'supertest';

import { getValidationPipeConfig } from '../../core/config/validation-pipe.config';
import { GrpcExceptionFilter } from '../../shared/filters/grpc-exception.filter';

import { LayoutModule } from './layout.module';

function fixture(screen: string, locale = 'ru'): GetLayoutResponse {
	return JSON.parse(
		readFileSync(
			join(
				__dirname,
				'../../../../contracts/layouts/v1/examples',
				locale,
				`${screen}.json`
			),
			'utf8'
		)
	) as GetLayoutResponse;
}

describe('Layout HTTP to gRPC integration', () => {
	let app: INestApplication<HttpServer>;
	let grpcServer: Server;
	let handler: handleUnaryCall<GetLayoutRequest, GetLayoutResponse>;
	const calls: GetLayoutRequest[] = [];

	beforeAll(async () => {
		grpcServer = new Server();
		const definition = loadSync(PROTO_PATHS.LAYOUT);
		grpcServer.addService(
			definition['layout.v1.LayoutService'] as ServiceDefinition,
			{
				getLayout: (...args: Parameters<typeof handler>) => {
					calls.push(args[0].request);
					handler(...args);
				}
			}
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
			imports: [LayoutModule]
		})
			.overrideProvider(ConfigService)
			.useValue(
				new ConfigService({
					LAYOUT_GRPC_URL: `127.0.0.1:${port}`,
					LAYOUT_GRPC_TIMEOUT_MS: 500
				})
			)
			.compile();
		app = module.createNestApplication();
		app.useGlobalPipes(new ValidationPipe(getValidationPipeConfig()));
		app.useGlobalFilters(new GrpcExceptionFilter());
		await app.init();
	});

	afterAll(async () => {
		await app?.close();
		grpcServer?.forceShutdown();
	});

	beforeEach(() => {
		calls.length = 0;
		handler = (_call, callback) => callback(null, fixture('home'));
	});

	it.each([
		['auth', Screen.SCREEN_AUTH],
		['home', Screen.SCREEN_HOME]
	])(
		'returns the complete %s layout with default query values',
		async (screen, grpcScreen) => {
			const layout = fixture(screen);
			handler = (_call, callback) => callback(null, layout);

			const response = await request(app.getHttpServer())
				.get(`/bdui/layout/${screen}`)
				.expect(200);

			expect(response.body).toEqual(layout);
			expect(calls).toEqual([
				{ screen: grpcScreen, locale: 'ru', schemaVersion: 1 }
			]);
		}
	);

	it('passes regional locale tags to LC and returns the effective fallback locale', async () => {
		const layout = fixture('auth');
		handler = (_call, callback) => callback(null, layout);

		const response = await request(app.getHttpServer())
			.get('/bdui/layout/auth?locale=en-US&schemaVersion=1')
			.expect(200);

		expect(response.body).toEqual(layout);
		expect(calls[0]).toEqual({
			screen: Screen.SCREEN_AUTH,
			locale: 'en-US',
			schemaVersion: 1
		});
	});

	it.each(['phone', 'otp'])(
		'returns only the %s step and shared presentation data',
		async (type) => {
			const layout = fixture('auth', 'en');
			const { pageTitle, brand, messages, phone, countrySelect, code } =
				layout.auth!;
			handler = (_call, callback) => callback(null, layout);

			const response = await request(app.getHttpServer())
				.get(`/bdui/layout/auth-step?type=${type}&locale=en-US`)
				.expect(200);

			expect(response.body).toEqual({
				type,
				schemaVersion: 1,
				revision: layout.revision,
				locale: 'en',
				pageTitle,
				brand,
				messages,
				...(type === 'phone' ? { phone, countrySelect } : { code })
			});
			expect(calls).toEqual([
				{
					screen: Screen.SCREEN_AUTH,
					locale: 'en-US',
					schemaVersion: 1
				}
			]);
		}
	);

	it('keeps the bottom-sheet shape and preserves published order, labels and URLs', async () => {
		const layout = fixture('home', 'en');
		const items = layout.home!.bottomNavigation!.items;
		items.reverse();
		items.pop();
		handler = (_call, callback) => callback(null, layout);

		const response = await request(app.getHttpServer())
			.get('/bdui/bottom-sheet?locale=en_US')
			.expect(200);

		expect(response.body).toEqual({
			items: items.map(({ image, label, link }) => ({
				image,
				label,
				link
			}))
		});
		expect(calls[0]).toEqual({
			screen: Screen.SCREEN_HOME,
			locale: 'en_US',
			schemaVersion: 1
		});
	});

	it('uses ru for the existing bottom-sheet request without query parameters', async () => {
		await request(app.getHttpServer())
			.get('/bdui/bottom-sheet')
			.expect(200);
		expect(calls[0]).toEqual({
			screen: Screen.SCREEN_HOME,
			locale: 'ru',
			schemaVersion: 1
		});
	});

	it('reads the current publication on every request', async () => {
		const layout = fixture('home');
		handler = (_call, callback) => callback(null, layout);
		await request(app.getHttpServer()).get('/bdui/layout/home').expect(200);
		layout.revision = 'home-ru-updated';
		layout.home!.bottomNavigation!.items[0].label!.value = 'Новая подпись';
		const response = await request(app.getHttpServer())
			.get('/bdui/layout/home')
			.expect(200);
		expect(response.body).toEqual(layout);
		expect(calls).toHaveLength(2);
	});

	it.each([
		'/bdui/layout/unknown',
		'/bdui/layout/auth?schemaVersion=2',
		'/bdui/layout/auth-step',
		'/bdui/layout/auth-step?type=code',
		'/bdui/layout/auth-step?type=phone&type=otp',
		'/bdui/layout/auth-step?type=otp&schemaVersion=2',
		'/bdui/layout/home?schemaVersion=0',
		'/bdui/layout/home?schemaVersion=invalid',
		'/bdui/layout/home?locale=ru&locale=en',
		'/bdui/bottom-sheet?schemaVersion=2'
	])('rejects invalid input before calling LC: %s', async (url) => {
		await request(app.getHttpServer()).get(url).expect(400);
		expect(calls).toHaveLength(0);
	});

	it.each([
		[status.INVALID_ARGUMENT, 400],
		[status.NOT_FOUND, 404],
		[status.INTERNAL, 500],
		[status.UNAVAILABLE, 503],
		[status.DEADLINE_EXCEEDED, 504]
	])('maps gRPC status %s to HTTP %s', async (code, httpStatus) => {
		handler = (_call, callback) => callback({ code, details: 'LC error' });
		await request(app.getHttpServer())
			.get('/bdui/layout/home')
			.expect(httpStatus)
			.expect({ statusCode: httpStatus, message: 'LC error' });
	});

	it('propagates bottom-sheet failures without returning hardcoded navigation', async () => {
		handler = (_call, callback) =>
			callback({ code: status.UNAVAILABLE, details: 'LC unavailable' });
		await request(app.getHttpServer())
			.get('/bdui/bottom-sheet')
			.expect(503);
	});

	it('bounds the request time and cancels an unresponsive gRPC call', async () => {
		const cancelled = new Promise<void>((resolve) => {
			handler = (call) => {
				call.once('cancelled', () => resolve());
			};
		});
		await request(app.getHttpServer())
			.get('/bdui/layout/home')
			.expect(504)
			.expect({ statusCode: 504, message: 'Layout service timed out' });
		await cancelled;
	});

	it.each([
		{ ...fixture('home'), schemaVersion: 2 },
		{ ...fixture('home'), revision: '' },
		{ ...fixture('home'), locale: 'de' },
		fixture('auth')
	])('rejects mismatched upstream metadata or content', async (layout) => {
		handler = (_call, callback) => callback(null, layout);
		await request(app.getHttpServer()).get('/bdui/layout/home').expect(502);
	});

	it.each([
		{ type: 'phone', partial: { countrySelect: undefined } },
		{ type: 'otp', partial: { code: undefined } },
		{ type: 'otp', partial: { messages: undefined } }
	])(
		'rejects incomplete $type step presentation',
		async ({ type, partial }) => {
			const layout = fixture('auth');
			layout.auth = { ...layout.auth!, ...partial };
			handler = (_call, callback) => callback(null, layout);

			await request(app.getHttpServer())
				.get(`/bdui/layout/auth-step?type=${type}`)
				.expect(502);
		}
	);

	it('rejects an absent bottom navigation instead of returning an empty success', async () => {
		handler = (_call, callback) =>
			callback(null, {
				...fixture('home'),
				home: { bottomNavigation: undefined }
			});
		await request(app.getHttpServer())
			.get('/bdui/bottom-sheet')
			.expect(502);
	});

	it('documents the HTTP routes and nested layout models in OpenAPI', () => {
		const document = SwaggerModule.createDocument(
			app,
			new DocumentBuilder().build()
		);
		expect(
			document.paths['/bdui/layout/{screen}'].get?.responses['200']
		).toEqual(
			expect.objectContaining({
				content: {
					'application/json': {
						schema: {
							allOf: [
								{ $ref: '#/components/schemas/LayoutResponse' }
							],
							oneOf: [
								{ required: ['auth'] },
								{ required: ['home'] }
							]
						}
					}
				}
			})
		);
		const authStep = document.paths['/bdui/layout/auth-step'].get;
		expect(authStep?.parameters).toContainEqual(
			expect.objectContaining({
				name: 'type',
				in: 'query',
				required: true
			})
		);
		expect(authStep?.responses['200']).toMatchObject({
			content: {
				'application/json': {
					schema: {
						oneOf: [
							{
								$ref: '#/components/schemas/AuthPhoneLayoutResponse'
							},
							{
								$ref: '#/components/schemas/AuthOtpLayoutResponse'
							}
						],
						discriminator: { propertyName: 'type' }
					}
				}
			}
		});
		expect(document.paths['/bdui/bottom-sheet'].get).toBeDefined();
		expect(document.paths['/bdui/layout/{screen}'].get?.tags).toEqual([
			'layout'
		]);
		for (const name of [
			'AuthLayoutResponse',
			'HomeLayoutResponse',
			'AuthMessagesResponse',
			'NavigationItemResponse'
		]) {
			expect(document.components?.schemas?.[name]).toBeDefined();
		}
	});
});
