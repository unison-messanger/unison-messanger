import { registerAs } from '@nestjs/config';
import { validateEnv } from '@unison-messanger/common';

import { RmqConfig } from '../interfaces/rmq.interface';
import { RmqValidator } from '../validators';

export const rmqEnv = registerAs<RmqConfig>('database', () => {
	validateEnv(process.env, RmqValidator);

	return {
		url: process.env.RMQ_URL
	};
});
