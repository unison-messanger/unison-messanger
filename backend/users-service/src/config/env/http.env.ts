import { registerAs } from '@nestjs/config';
import { validateEnv } from '@unison-messanger/common';

import type { HttpConfig } from '../interfaces/http.interface';
import { HttpValidator } from '../validators';

export const httpEnv = registerAs<HttpConfig>('http', () => {
	validateEnv(process.env, HttpValidator);

	return {
		bindAddress: process.env.HTTP_BIND_ADDRESS || '127.0.0.1',
		port: parseInt(process.env.HTTP_PORT)
	};
});
