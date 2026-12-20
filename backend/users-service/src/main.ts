import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';

import { AppModule } from './app.module';
import type { AllConfigs } from './config';
import { createGrpcServer } from './infrastructure/grpc/grpc.server';

async function bootstrap() {
	const app = await NestFactory.create(AppModule);

	const config = app.get(ConfigService<AllConfigs>);

	console.log('GRPC HOST: ', config.get('grpc.host', { infer: true }));
	console.log('GRPC PORT: ', config.get('grpc.port', { infer: true }));
	console.log('HTTP PORT: ', config.get('http.port', { infer: true }));

	createGrpcServer(app, config);

	await app.startAllMicroservices();

	const httpPort = config.get('http.port', { infer: true });
	// Only the internal gateway should supply the avatar owner's identity.
	const bindAddress = config.get('http.bindAddress', { infer: true });
	await app.listen(httpPort, bindAddress);
}

void bootstrap();
