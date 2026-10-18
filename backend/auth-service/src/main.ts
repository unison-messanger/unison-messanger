import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';

import { AppModule } from './app.module';
import type { AllConfigs } from './config';
import { createGrpcServer } from './infrastructure/grpc/grpc.server';

async function bootstrap() {
	const app = await NestFactory.create(AppModule);

	const config = app.get(ConfigService<AllConfigs>);

	console.log('DB PORT: ', config.get('database.port', { infer: true }));
	console.log('GRPC HOST: ', config.get('grpc.host', { infer: true }));
	console.log('REDIS HOST: ', config.get('redis.host', { infer: true }));
	console.log('RMQ URL: ', config.get('rmq.url', { infer: true }));

	createGrpcServer(app, config);

	await app.startAllMicroservices();
	await app.init();
}

bootstrap();
