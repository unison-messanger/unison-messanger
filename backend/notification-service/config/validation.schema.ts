import { z } from 'zod';

export enum Environment {
	Development = 'development',
	Production = 'production',
	Test = 'test'
}

export default z.object({
	NODE_ENV: z.enum(Environment).default(Environment.Development),

	RMQ_URL: z.string().nonempty(),
	RMQ_QUEUE: z.string().nonempty(),

	NOTISEND_BASE_URL: z.url().nonempty(),
	NOTISEND_PROJECT_NAME: z.string().nonempty(),
	NOTISEND_RECIPIENTS: z.string().nonempty(),
	NOTISEND_API_KEY: z.string().nonempty()
});
