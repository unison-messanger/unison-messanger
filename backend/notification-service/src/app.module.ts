import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import configuration from '../config/configuration';

import { RmqModule } from './infrastructure/rmq/rmq.module';
import { NotificationModule } from './modules/notification/notification.module';
import { SmsModule } from './infrastructure/sms/sms.module';

@Module({
	imports: [
		ConfigModule.forRoot({
			isGlobal: true,
			load: [configuration],
			expandVariables: true
		}),
		RmqModule,
		NotificationModule,
		SmsModule
	]
})
export class AppModule {}
