import { HttpService } from '@nestjs/axios';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
	catchError,
	delay,
	firstValueFrom,
	retryWhen,
	scan,
	throwError,
	timeout
} from 'rxjs';

import { SMS_OPTIONS } from './constants';
import type { SendSmsRequest, SendSmsResponse, SmsOptions } from './interfaces';

@Injectable()
export class SmsService {
	private readonly logger = new Logger();
	private readonly BASE_URL: string;

	public constructor(
		private readonly configService: ConfigService,
		private readonly httpService: HttpService,
		@Inject(SMS_OPTIONS) private readonly options: SmsOptions
	) {
		this.BASE_URL = this.configService.getOrThrow<string>('NOTISEND_BASE_URL');
	}

	public async sendOtp(phone: string, otp: string) {
		// TODO: restore real Notisend delivery
		this.logger.log(`[DEV] OTP for ${phone}: ${otp}`);
		return { ok: true };
	}

	public async send(data: SendSmsRequest): Promise<SendSmsResponse> {
		const formData = new FormData();

		formData.append(
			'project',
			this.configService.getOrThrow<string>('NOTISEND_PROJECT_NAME')
		);
		formData.append('recipients', data.phone.replace('+', ''));
		formData.append('message', data.text);
		formData.append(
			'apikey',
			this.configService.getOrThrow<string>('NOTISEND_API_KEY')
		);


		console.log('formData: ', formData);
		return this.request<SendSmsResponse>('GET', '/send', formData);
	}

	private async request<T>(
		method: 'GET' | 'POST',
		path: string,
		body?: any
	): Promise<T> {
		const url = `${this.BASE_URL}${path}`;

		try {
			const request = this.httpService
				.request({
					method,
					url,
					data: body,
					headers: {
						Accept: 'applications/json'
					}
				})
				.pipe(
					timeout(7000),
					retryWhen((errors) =>
						errors.pipe(
							scan((retryCount, error) => {
								if (retryCount >= 2) throw error;

								this.logger.warn(
									`Retry request ${method} ${path}: ${retryCount + 1}/3`
								);

								return retryCount + 1;
							}, 0),
							delay(1000)
						)
					),
					catchError((error) => {
						const details =
							error.response.data ?? error.message ?? error;

						this.logger.error(
							`Notisend API Error (${method} ${path})\n${JSON.stringify(details)}`
						);

						return throwError(() => error);
					})
				);

			const response = await firstValueFrom(request);

			return response.data;
		} catch (error) {
			this.logger.error(
				`Request has failed (${method} ${path}): ${error.message}`
			);

			throw error;
		}
	}
}
