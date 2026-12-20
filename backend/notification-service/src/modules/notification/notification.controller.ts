import { Controller, Logger } from '@nestjs/common';
import { Ctx, EventPattern, Payload, RmqContext } from '@nestjs/microservices';
import type { OtpRequestedEvent } from '@unison-messanger/contracts';

import { RmqService } from '../../infrastructure/rmq/rmq.service';

import { NotificationService } from './notification.service';

@Controller()
export class NotificationController {
	private readonly logger = new Logger(NotificationController.name);

	public constructor(
		private readonly notificationService: NotificationService,
		private readonly rmqService: RmqService
	) {}

	@EventPattern('auth.otp.requested')
	public async otpRequested(
		@Payload() data: OtpRequestedEvent,
		@Ctx() ctx: RmqContext
	) {
		try {
			await this.notificationService.sendOtp(data);
		} catch {
			this.logger.error('OTP delivery failed');
			this.rmqService.nack(ctx);
			return;
		}
		this.rmqService.ack(ctx);
	}
}
