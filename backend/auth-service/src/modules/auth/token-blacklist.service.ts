import { createHash } from 'crypto';

import { Injectable } from '@nestjs/common';

import { RedisService } from '@/infrastructure/redis/redis.service';

import { JwtService } from '../jwt/jwt.service';

@Injectable()
export class TokenBlacklistService {
	private readonly keyPrefix = 'jwt:blacklist:';

	public constructor(
		private readonly redisService: RedisService,
		private readonly jwtService: JwtService
	) {}

	public async blacklist(token?: string): Promise<void> {
		if (!token) {
			return;
		}

		const ttl = this.jwtService.getRemainingTtlSeconds(token);

		if (ttl <= 0) {
			return;
		}

		await this.redisService.setex(this.key(token), ttl, '1');
	}

	public async isBlacklisted(token?: string): Promise<boolean> {
		if (!token) {
			return false;
		}

		const exists = await this.redisService.exists(this.key(token));

		return exists === 1;
	}

	private key(token: string): string {
		const hash = createHash('sha256').update(token).digest('hex');

		return `${this.keyPrefix}${hash}`;
	}
}
