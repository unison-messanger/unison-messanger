import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';
import { PROTO_PATHS } from '@unison-messanger/contracts';

import { AppModule } from './app.module';
import type { AllConfigs } from './config';
import { createGrpcServer } from './infrastructure/grpc/grpc.server';

async function bootstrap() {
	const app = await NestFactory.create(AppModule);

	const config = app.get(ConfigService<AllConfigs>);

	// console.log('DB PORT: ', config.getOrThrow<number>('DATABASE_PORT'));
	console.log('GRPC HOST: ', config.get('grpc.host', { infer: true }));
	console.log('REDIS HOST: ', config.get('redis.host', { infer: true }));
	// console.log('RMQ URL: ', config.getOrThrow<string>('RMQ_URL'));

	createGrpcServer(app, config);

	await app.startAllMicroservices();
	await app.init();
}

bootstrap();
