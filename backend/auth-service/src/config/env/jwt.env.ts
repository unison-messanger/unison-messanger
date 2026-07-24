import { registerAs } from '@nestjs/config';
import { validateEnv } from '@unison-messanger/common';

import type { JwtConfig } from '../interfaces';
import { JwtValidator } from '../validators';

export const jwtEnv = registerAs<JwtConfig>('jwt', () => {
	validateEnv(process.env, JwtValidator);

	return {
		secret: process.env.JWT_SECRET,
		accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN,
		refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN
	};
});
