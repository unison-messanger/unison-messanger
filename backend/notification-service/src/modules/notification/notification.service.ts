import { Injectable } from '@nestjs/common';
import { OtpRequestedEvent } from '@unison-messanger/contracts';

import { SmsService } from '../../infrastructure/sms/sms.service';

@Injectable()
export class NotificationService {
	public constructor(private readonly smsService: SmsService) {}

	public sendOtp(data: OtpRequestedEvent) {
		const { phone, code } = data;

		return this.smsService.sendOtp(phone, code);
	}
}
