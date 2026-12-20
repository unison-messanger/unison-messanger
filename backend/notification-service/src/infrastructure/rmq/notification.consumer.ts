import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ServerRMQ } from '@nestjs/microservices';
import { firstValueFrom, from, timeout } from 'rxjs';

type ConsumerChannel = {
	checkQueue(queue: string): Promise<{ consumerCount: number }>;
};

@Injectable()
export class NotificationConsumer extends ServerRMQ {
	private consumer?: ConsumerChannel;

	constructor(config: ConfigService) {
		super({
			urls: [config.getOrThrow<string>('rmq.url')],
			queue: config.getOrThrow<string>('rmq.queue'),
			queueOptions: { durable: true },
			noAck: false,
			prefetchCount: 1,
			persistent: true
		});
	}

	public override async setupChannel(
		channel: ConsumerChannel,
		ready: () => void
	) {
		await super.setupChannel(channel, ready);
		this.consumer = channel;
	}

	public override async handleMessage(
		message: Record<string, unknown> | null,
		channel: ConsumerChannel
	) {
		// RabbitMQ sends null when the broker cancels this subscription.
		if (message === null) {
			if (this.consumer === channel) this.consumer = undefined;
			return;
		}
		await super.handleMessage(message, channel);
	}

	public async isReady(): Promise<boolean> {
		const channel = this.consumer;
		if (!channel) return false;
		try {
			// A live connection alone does not imply a functioning consumer.
			const { consumerCount } = await firstValueFrom(
				from(channel.checkQueue(this.queue)).pipe(timeout(1200))
			);
			return this.consumer === channel && consumerCount > 0;
		} catch {
			return false;
		}
	}
}
