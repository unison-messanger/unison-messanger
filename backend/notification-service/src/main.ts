import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { type MicroserviceOptions, Transport } from '@nestjs/microservices';

import { AppModule } from './app.module';

async function bootstrap() {
	const app = await NestFactory.create(AppModule);

	const config = app.get(ConfigService);

	const rmqUrl = config.get<string>('rmq.url', { infer: true });
	const rmqQueue = config.get<string>('rmq.queue', { infer: true });

	app.connectMicroservice<MicroserviceOptions>({
		transport: Transport.RMQ,
		options: {
			urls: [rmqUrl!],
			queue: rmqQueue,
			queueOptions: {
				durable: true
			},
			noAck: false,
			prefetchCount: 1,
			persistent: true
		}
	});

	await app.startAllMicroservices();
	await app.init();
}
bootstrap();
