import { HttpService } from '@nestjs/axios';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';

import { SMS_OPTIONS } from './constants';
import type { SendSmsRequest, SendSmsResponse, SmsOptions } from './interfaces';

@Injectable()
export class SmsService {
	private readonly logger = new Logger(SmsService.name);

	public constructor(
		private readonly configService: ConfigService,
		private readonly httpService: HttpService,
		@Inject(SMS_OPTIONS) private readonly options: SmsOptions
	) {}

	public async sendOtp(phone: string, otp: string): Promise<SendSmsResponse> {
		const environment = this.configService.get<string>('app.nodeEnv');
		if (environment === 'production') {
			return this.send({
				phone,
				text: `Код подтверждения STREAM: ${otp}`
			});
		}
		if (environment === 'development') {
			this.logger.log(`[DEV] OTP for ${phone}: ${otp}`);
		}
		return { ok: true };
	}

	public async send(data: SendSmsRequest): Promise<SendSmsResponse> {
		const url = new URL(this.options.baseUrl);
		if (
			url.protocol !== 'https:' ||
			url.username ||
			url.password ||
			url.search ||
			url.hash
		) {
			throw new Error('Invalid HTTPS SMS provider URL');
		}
		url.pathname = url.pathname.replace(/\/+$/, '') + '/send';

		const form = new URLSearchParams({
			project: this.configService.getOrThrow<string>('notisend.project'),
			recipients: data.phone.replace(/^\+/, ''),
			message: data.text,
			apikey: this.options.apiKey
		});

		let status: string | undefined;
		try {
			const response = await firstValueFrom(
				this.httpService.post<{ status?: string }>(
					url.href,
					form.toString(),
					{
						headers: {
							Accept: 'application/json',
							'Content-Type': 'application/x-www-form-urlencoded'
						},
						maxRedirects: 0,
						timeout: 7000
					}
				)
			);
			status = response.data?.status;
		} catch {
			throw new Error('SMS provider request failed');
		}
		if (status !== 'success') {
			throw new Error('SMS provider rejected the request');
		}
		return { ok: true };
	}
}
