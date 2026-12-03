import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import type { Request } from 'express';
import { ExtractJwt, Strategy } from 'passport-jwt';

import { AccountAccessClient } from '../account-access/account-access.client';

export interface JwtPayload {
	userId: string;
	phone: string;
	admin?: boolean;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
	public constructor(
		configService: ConfigService,
		private readonly accounts: AccountAccessClient
	) {
		super({
			jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
			ignoreExpiration: false,
			secretOrKey: configService.getOrThrow<string>('JWT_SECRET'),
			passReqToCallback: true
		});
	}

	public async validate(
		req: Request,
		payload: JwtPayload
	): Promise<JwtPayload> {
		const accessToken = ExtractJwt.fromAuthHeaderAsBearerToken()(req);

		if (!accessToken || !payload?.userId) {
			throw new UnauthorizedException('Invalid token payload');
		}

		const principal = await this.accounts.request(
			this.accounts.service.checkAccess({ accessToken })
		);
		if (principal.userId !== payload.userId) {
			throw new UnauthorizedException('Invalid account');
		}

		return {
			userId: payload.userId,
			phone: payload.phone,
			admin: principal.admin === true
		};
	}
}
