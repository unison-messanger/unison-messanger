import { Controller } from '@nestjs/common';
import { Ctx, EventPattern, Payload, RmqContext } from '@nestjs/microservices';
import type { OtpRequestedEvent } from '@unison-messanger/contracts';
import { RmqService } from 'src/infrastructure/rmq/rmq.service';

import { NotificationService } from './notification.service';

@Controller()
export class NotificationController {
	public constructor(
		private readonly notificationService: NotificationService,
		private readonly rmqService: RmqService
	) {}

	@EventPattern('auth.otp.requested')
	public async otpRequested(
		@Payload() data: OtpRequestedEvent,
		@Ctx() ctx: RmqContext
	) {
		console.log('OTP event recieved: ', data);
		try {
			console.log('OTP event recieved: ', data);

			await this.notificationService.sendOtp(data);

			this.rmqService.ack(ctx);
		} catch (error) {
			console.error('OTP processing error: ', error.message ?? error);

			this.rmqService.nack(ctx);
		}
	}
}
