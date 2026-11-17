import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import request from 'supertest';

import { getCorsConfig } from '../../core/config/cors.config';
import { getValidationPipeConfig } from '../../core/config/validation-pipe.config';

import { TankerModule } from './tanker.module';

describe('Tanker gateway routes', () => {
	let app: INestApplication<Server>;
	const config = new ConfigService({
		HTTP_CORS: 'http://localhost:3000',
		TANKER_HTTP_URL: 'http://tanker.test'
	});

	beforeAll(async () => {
		const module = await Test.createTestingModule({
			imports: [TankerModule]
		})
			.overrideProvider(ConfigService)
			.useValue(config)
			.compile();
		app = module.createNestApplication();
		app.useGlobalPipes(new ValidationPipe(getValidationPipeConfig()));
		app.enableCors(getCorsConfig(config));
		await app.init();
	});

	afterEach(() => jest.restoreAllMocks());
	afterAll(async () => app?.close());

	it('serves a translation to a browser before authentication', async () => {
		const translation = { key: 'auth.login', value: 'Login' };
		const fetch = jest
			.spyOn(globalThis, 'fetch')
			.mockResolvedValueOnce(Response.json(translation));

		await request(app.getHttpServer())
			.get('/tanker/translations/auth/en?key=auth.login')
			.set('Origin', 'http://localhost:3000')
			.expect('Access-Control-Allow-Origin', 'http://localhost:3000')
			.expect(200, translation);
		expect(fetch).toHaveBeenCalledWith(
			'http://tanker.test/tanker/translations/auth/en?key=auth.login',
			expect.any(Object)
		);
	});

	it('rejects duplicate keys before calling tanker-service', async () => {
		const fetch = jest.spyOn(globalThis, 'fetch');
		await request(app.getHttpServer())
			.get('/tanker/translations/auth/en?key=auth.login&key=auth.phone')
			.expect(400);
		expect(fetch).not.toHaveBeenCalled();
	});

	it('preserves not-found responses from tanker-service', async () => {
		const message = 'Unknown namespace or locale';
		jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
			Response.json({ message }, { status: 404 })
		);
		await request(app.getHttpServer())
			.get('/tanker/translations/auth/unknown')
			.expect(404, { statusCode: 404, message });
	});
});
