import { z } from 'zod';

export enum Environment {
	Development = 'development',
	Production = 'production',
	Test = 'test'
}

export default z.object({
	NODE_ENV: z.enum(Environment).default(Environment.Development),
	HTTP_BIND_ADDRESS: z.string().trim().min(1).default('127.0.0.1'),
	HTTP_PORT: z.coerce.number().int().min(1).max(65535).default(8085),

	RMQ_URL: z.string().nonempty(),
	RMQ_QUEUE: z.string().nonempty(),

	NOTISEND_BASE_URL: z.url().nonempty(),
	NOTISEND_PROJECT_NAME: z.string().nonempty(),
	NOTISEND_API_KEY: z.string().nonempty()
});
