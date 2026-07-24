import validationSchema from './validation.schema';

export default () => {
	const parsed = validationSchema.safeParse(process.env);

	if (!parsed.success) {
		console.error('Environment variables are invalid');
		process.exit(1);
	}

	const env = parsed.data;

	return {
		app: {
			nodeEnv: env.NODE_ENV
		},

		rmq: {
			url: env.RMQ_URL,
			queue: env.RMQ_QUEUE
		},

		notisend: {
			baseUrl: env.NOTISEND_BASE_URL,
			apiKey: env.NOTISEND_API_KEY,
			recipients: env.NOTISEND_RECIPIENTS,
			project: env.NOTISEND_PROJECT_NAME
		}
	};
};
