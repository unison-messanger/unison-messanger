import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtSignOptions, JwtService as NestJwtService } from '@nestjs/jwt';

import { AllConfigs } from '@/config';

import { ITokenPayload } from '../../config/interfaces/jwt.intreface';

@Injectable()
export class JwtService {
	public constructor(
		private readonly configService: ConfigService<AllConfigs>,
		private readonly jwtService: NestJwtService
	) {}

	public generateToken(
		tokenType: 'access' | 'refresh',
		payload: ITokenPayload
	) {
		const expiresIn =
			tokenType === 'access'
				? this.configService.get('jwt.accessExpiresIn', { infer: true })
				: this.configService.get('jwt.refreshExpiresIn', {
						infer: true
					});

		return this.jwtService.sign(payload, {
			expiresIn,
			secret: this.configService.get('jwt.secret', { infer: true })
		} as JwtSignOptions);
	}

	public verifyToken(token: string): ITokenPayload {
		return this.jwtService.verify<ITokenPayload>(token, {
			secret: this.configService.get('jwt.secret', { infer: true })
		});
	}

	public getRemainingTtlSeconds(token: string): number {
		const decoded = this.jwtService.decode<{ exp?: number }>(token);

		if (!decoded?.exp) {
			return 0;
		}

		return decoded.exp - Math.floor(Date.now() / 1000);
	}
}
