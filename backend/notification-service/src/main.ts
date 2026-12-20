import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { MicroserviceOptions } from '@nestjs/microservices';

import { AppModule } from './app.module';
import { NotificationConsumer } from './infrastructure/rmq/notification.consumer';

async function bootstrap() {
	const app = await NestFactory.create(AppModule);

	const config = app.get(ConfigService);

	app.connectMicroservice<MicroserviceOptions>({
		strategy: app.get(NotificationConsumer)
	});

	await app.startAllMicroservices();
	await app.listen(
		config.getOrThrow<number>('http.port'),
		config.getOrThrow<string>('http.bindAddress')
	);
}
void bootstrap();
