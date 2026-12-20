import type { HttpService } from '@nestjs/axios';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { of, throwError } from 'rxjs';

import { SmsService } from './sms.service';

describe('SmsService OTP delivery', () => {
	const endpoint = 'https://provider.example.invalid/api/message';
	const phone = '+12025550123';
	const otp = '123456';

	function createService(environment: 'development' | 'production') {
		const post = jest.fn<
			unknown,
			[string, string, { maxRedirects: number }]
		>();
		const config = new ConfigService({
			app: { nodeEnv: environment },
			notisend: { project: 'stream-test' }
		});
		const http = { post } as unknown as HttpService;
		const service = new SmsService(config, http, {
			baseUrl: endpoint,
			apiKey: 'test-key'
		});
		return { service, post };
	}

	afterEach(() => jest.restoreAllMocks());

	it('submits production OTPs to the provider without logging the code', async () => {
		const log = jest
			.spyOn(Logger.prototype, 'log')
			.mockImplementation(() => {});
		const { service, post } = createService('production');
		post.mockReturnValue(of({ data: { status: 'success' } }));

		await expect(service.sendOtp(phone, otp)).resolves.toEqual({
			ok: true
		});
		expect(post).toHaveBeenCalledTimes(1);
		const [url, body, options] = post.mock.calls[0];
		expect(url).toBe(endpoint + '/send');
		expect(Object.fromEntries(new URLSearchParams(body))).toEqual({
			project: 'stream-test',
			recipients: phone.slice(1),
			message: 'Код подтверждения STREAM: ' + otp,
			apikey: 'test-key'
		});
		expect(options.maxRedirects).toBe(0);
		expect(log).not.toHaveBeenCalled();
	});

	it('logs a test code in development without contacting the provider', async () => {
		const log = jest
			.spyOn(Logger.prototype, 'log')
			.mockImplementation(() => {});
		const { service, post } = createService('development');

		await expect(service.sendOtp(phone, otp)).resolves.toEqual({
			ok: true
		});
		expect(post).not.toHaveBeenCalled();
		expect(log).toHaveBeenCalledWith(`[DEV] OTP for ${phone}: ${otp}`);
	});

	it('rejects provider failures without returning request secrets', async () => {
		const { service, post } = createService('production');
		post.mockReturnValueOnce(
			of({ data: { status: 'error', message: otp } })
		);
		post.mockReturnValueOnce(
			throwError(() => new Error('secret provider payload'))
		);

		await expect(service.sendOtp(phone, otp)).rejects.toThrow(
			'SMS provider rejected the request'
		);
		await expect(service.sendOtp(phone, otp)).rejects.toThrow(
			'SMS provider request failed'
		);
	});
});
