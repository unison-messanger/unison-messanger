import { Injectable, Logger } from '@nestjs/common';
import { RmqContext } from '@nestjs/microservices';

type Delivery = { fields?: { deliveryTag?: number } };
type DeliveryChannel = {
	ack(message: Delivery): void;
	nack(message: Delivery, allUpTo: boolean, requeue: boolean): void;
};

@Injectable()
export class RmqService {
	private readonly logger = new Logger(RmqService.name);

	public ack(context: RmqContext): void {
		const channel = context.getChannelRef() as DeliveryChannel;
		const message: Delivery = context.getMessage();
		const tag = message?.fields?.deliveryTag;

		if (!tag) return;

		channel.ack(message);

		this.logger.debug(
			`ACK (pattern): ${context.getPattern()}, tag: ${tag}`
		);
	}

	public nack(context: RmqContext, requeue = false): void {
		const channel = context.getChannelRef() as DeliveryChannel;
		const message: Delivery = context.getMessage();
		const tag = message?.fields?.deliveryTag;

		if (!tag) return;

		channel.nack(message, false, requeue);

		if (requeue)
			this.logger.warn(
				`NACK response (pattern): ${context.getPattern()}, tag: ${tag}`
			);
		else
			this.logger.error(
				`NACK drop (pattern): ${context.getPattern()}, tag: ${tag}`
			);
	}
}
