import { registerAs } from '@nestjs/config';
import { validateEnv } from '@unison-messanger/common';

import type { MediaConfig } from '../interfaces/media.interface';
import { MediaValidator } from '../validators';

export const mediaEnv = registerAs<MediaConfig>('media', () => {
	validateEnv(process.env, MediaValidator);

	const baseUrl = process.env.MEDIA_SERVICE_URL!;

	return {
		baseUrl,
		publicUrl: process.env.MEDIA_PUBLIC_URL || baseUrl,
		jwtSecret: process.env.JWT_SECRET!
	};
});
