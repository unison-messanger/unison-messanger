import { Injectable } from '@nestjs/common';
import type { OtpRequestedEvent } from '@unison-messanger/contracts';

import { SmsService } from '../../infrastructure/sms/sms.service';

@Injectable()
export class NotificationService {
	public constructor(private readonly smsService: SmsService) {}

	public sendOtp(data: OtpRequestedEvent) {
		if (
			typeof data?.phone !== 'string' ||
			!/^\+[1-9]\d{1,14}$/.test(data.phone) ||
			typeof data.code !== 'string' ||
			!/^\d{6}$/.test(data.code)
		) {
			throw new Error('Invalid OTP event');
		}
		const { phone, code } = data;

		return this.smsService.sendOtp(phone, code);
	}
}
