import { registerAs } from '@nestjs/config';
import { validateEnv } from '@unison-messanger/common';

import type { MediaConfig } from '../interfaces/media.interface';
import { MediaValidator } from '../validators';

export const mediaEnv = registerAs<MediaConfig>('media', () => {
	validateEnv(process.env, MediaValidator);

	return {
		baseUrl: process.env.MEDIA_SERVICE_URL
	};
});
