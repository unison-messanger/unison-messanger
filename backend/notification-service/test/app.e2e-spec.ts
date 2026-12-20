import { RmqContext } from '@nestjs/microservices';
import { Test, TestingModule } from '@nestjs/testing';

import { AppModule } from '../src/app.module';
import { SmsService } from '../src/infrastructure/sms/sms.service';
import { NotificationController } from '../src/modules/notification/notification.controller';

describe('OTP notification delivery', () => {
	let app: TestingModule;
	let controller: NotificationController;
	const sendOtp = jest.fn();
	const channel = { ack: jest.fn(), nack: jest.fn() };
	const message = { fields: { deliveryTag: 1 } };
	const ctx = new RmqContext([message, channel, 'auth.otp.requested']);
	const event = { phone: '+12025550123', code: '012345' };

	beforeAll(async () => {
		Object.assign(process.env, {
			NODE_ENV: 'test',
			RMQ_URL: 'amqp://localhost',
			RMQ_QUEUE: 'notifications_test',
			NOTISEND_BASE_URL: 'https://provider.example.invalid',
			NOTISEND_PROJECT_NAME: 'test',
			NOTISEND_API_KEY: 'test'
		});
		app = await Test.createTestingModule({
			imports: [AppModule]
		})
			.overrideProvider(SmsService)
			.useValue({ sendOtp })
			.compile();
		await app.init();
		controller = app.get(NotificationController);
	});

	afterAll(async () => app.close());
	beforeEach(() => {
		jest.clearAllMocks();
	});

	it('acknowledges the original event only after the SMS is accepted', async () => {
		sendOtp.mockResolvedValueOnce({ ok: true });
		const delivery = controller.otpRequested(event, ctx);
		expect(channel.ack).not.toHaveBeenCalled();
		await delivery;
		expect(sendOtp).toHaveBeenCalledWith(event.phone, event.code);
		expect(channel.ack).toHaveBeenCalledWith(message);
		expect(channel.nack).not.toHaveBeenCalled();
	});

	it('does not requeue a failed SMS for duplicate delivery', async () => {
		sendOtp.mockRejectedValueOnce(new Error('Delivery failed'));
		await controller.otpRequested(event, ctx);
		expect(channel.ack).not.toHaveBeenCalled();
		expect(channel.nack).toHaveBeenCalledWith(message, false, false);
	});

	it.each([
		{ ...event, phone: '' },
		{ ...event, code: '12345' }
	])(
		'rejects malformed events before contacting the SMS provider',
		async (invalid) => {
			await controller.otpRequested(invalid, ctx);
			expect(sendOtp).not.toHaveBeenCalled();
			expect(channel.ack).not.toHaveBeenCalled();
			expect(channel.nack).toHaveBeenCalledWith(message, false, false);
		}
	);
});
