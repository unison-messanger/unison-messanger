import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import request from 'supertest';

import { HealthController } from '@/health.controller';
import { PrismaService } from '@/infrastructure/prisma/prisma.service';

it('GET /health/ready checks PostgreSQL on each call and hides connection errors', async () => {
	const query = jest
		.fn()
		.mockResolvedValueOnce([{ value: 1 }])
		.mockRejectedValueOnce(
			new Error('Private database connection details')
		);
	const module = await Test.createTestingModule({
		controllers: [HealthController],
		providers: [{ provide: PrismaService, useValue: { $queryRaw: query } }]
	}).compile();
	const app = module.createNestApplication<INestApplication<Server>>();
	try {
		await app.init();
		const server = request(app.getHttpServer());
		await server
			.get('/health/ready')
			.expect('Cache-Control', 'no-store')
			.expect(200, { status: 'ready' });
		await server.get('/health/ready').expect(503, { status: 'not_ready' });
		expect(query).toHaveBeenCalledTimes(2);
		expect(query).toHaveBeenCalledWith(['SELECT 1']);
	} finally {
		await app.close();
	}
});
