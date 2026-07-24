import { Injectable } from '@nestjs/common';
import { SmsService } from '../../infrastructure/sms/sms.service';
import { OtpRequestedEvent } from '@unison-messanger/contracts';

@Injectable()
export class NotificationService {
    public constructor(private readonly smsService: SmsService) {}

    public async sendOtp(data: OtpRequestedEvent) {
        const { phone, code } = data;
        
        await this.smsService.sendOtp(phone, code);
    }
}
