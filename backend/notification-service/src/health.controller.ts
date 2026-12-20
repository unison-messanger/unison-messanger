import {
	Controller,
	Get,
	Header,
	ServiceUnavailableException
} from '@nestjs/common';

import { NotificationConsumer } from './infrastructure/rmq/notification.consumer';

@Controller('health')
export class HealthController {
	constructor(private readonly consumer: NotificationConsumer) {}

	@Get('ready')
	@Header('Cache-Control', 'no-store')
	public async ready() {
		if (!(await this.consumer.isReady())) {
			throw new ServiceUnavailableException({ status: 'not_ready' });
		}
		return { status: 'ready' };
	}
}
