import { ConfigService } from '@nestjs/config';

import { HealthController } from './health.controller';
import { NotificationConsumer } from './infrastructure/rmq/notification.consumer';

describe('Notification readiness', () => {
	const queue = 'notification-test';
	const unavailable = { status: 503, response: { status: 'not_ready' } };

	function createConsumer() {
		const consumer = new NotificationConsumer(
			new ConfigService({ rmq: { queue, url: 'amqp://localhost' } })
		);
		const channel = {
			assertQueue: jest.fn(),
			prefetch: jest.fn(),
			consume: jest.fn(),
			checkQueue: jest.fn().mockResolvedValue({ consumerCount: 1 })
		};
		return { consumer, channel, health: new HealthController(consumer) };
	}

	it('checks the actual subscription and recovers when the channel is replaced', async () => {
		const { consumer, channel, health } = createConsumer();
		await expect(health.ready()).rejects.toMatchObject(unavailable);
		await consumer.setupChannel(channel, jest.fn());
		expect(channel.consume).toHaveBeenCalledWith(
			queue,
			expect.any(Function),
			expect.objectContaining({ noAck: false })
		);
		await expect(health.ready()).resolves.toEqual({ status: 'ready' });
		expect(channel.checkQueue).toHaveBeenCalledWith(queue);
		channel.checkQueue.mockResolvedValueOnce({ consumerCount: 0 });
		await expect(health.ready()).rejects.toMatchObject(unavailable);
		channel.checkQueue.mockRejectedValueOnce(new Error('channel closed'));
		await expect(health.ready()).rejects.toMatchObject(unavailable);
		await consumer.handleMessage(null, channel);
		await expect(health.ready()).rejects.toMatchObject(unavailable);
		await consumer.setupChannel({ ...channel }, jest.fn());
		await consumer.handleMessage(null, channel);
		await expect(health.ready()).resolves.toEqual({ status: 'ready' });
	});

	it('times out before the gateway when the broker stops responding', async () => {
		jest.useFakeTimers();
		try {
			const { consumer, channel, health } = createConsumer();
			await consumer.setupChannel(channel, jest.fn());
			channel.checkQueue.mockReturnValueOnce(new Promise(() => {}));
			const probe = expect(health.ready()).rejects.toMatchObject(
				unavailable
			);
			await jest.advanceTimersByTimeAsync(1500);
			await probe;
		} finally {
			jest.useRealTimers();
		}
	});
});
