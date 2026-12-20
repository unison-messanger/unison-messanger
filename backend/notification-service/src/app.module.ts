import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import configuration from '../config/configuration';

import { HealthController } from './health.controller';
import { NotificationConsumer } from './infrastructure/rmq/notification.consumer';
import { RmqModule } from './infrastructure/rmq/rmq.module';
import { NotificationModule } from './modules/notification/notification.module';

@Module({
	imports: [
		ConfigModule.forRoot({
			isGlobal: true,
			load: [configuration],
			expandVariables: true
		}),
		RmqModule,
		NotificationModule
	],
	controllers: [HealthController],
	providers: [NotificationConsumer]
})
export class AppModule {}
