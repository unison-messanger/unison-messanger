import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import type { Request } from 'express';
import { ExtractJwt, Strategy } from 'passport-jwt';

import { TokenBlacklistService } from './token-blacklist.service';

export interface JwtPayload {
	userId: string;
	phone: string;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
	public constructor(
		configService: ConfigService,
		private readonly tokenBlacklistService: TokenBlacklistService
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
		const token = ExtractJwt.fromAuthHeaderAsBearerToken()(req);

		if (!payload?.userId) {
			throw new UnauthorizedException('Invalid token payload');
		}

		if (
			await this.tokenBlacklistService.isBlacklisted(token ?? undefined)
		) {
			throw new UnauthorizedException('Token has been revoked');
		}

		return {
			userId: payload.userId,
			phone: payload.phone
		};
	}
}
