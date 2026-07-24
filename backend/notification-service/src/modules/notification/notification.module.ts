import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { getSmsConfig } from '../../../config/factories';
import { SmsModule } from '../../infrastructure/sms/sms.module';

import { NotificationController } from './notification.controller';
import { NotificationService } from './notification.service';

@Module({
	imports: [
		SmsModule.registerAsync({
			useFactory: getSmsConfig,
			inject: [ConfigService]
		})
	],
	controllers: [NotificationController],
	providers: [NotificationService]
})
export class NotificationModule {}
