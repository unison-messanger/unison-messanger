import { createHash } from 'crypto';

import {
	Injectable,
	Logger,
	OnModuleDestroy,
	OnModuleInit
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

@Injectable()
export class TokenBlacklistService implements OnModuleInit, OnModuleDestroy {
	private readonly logger = new Logger(TokenBlacklistService.name);
	private readonly keyPrefix = 'jwt:blacklist:';
	private readonly redis: Redis;

	public constructor(private readonly configService: ConfigService) {
		this.redis = new Redis({
			username: this.configService.get<string>('REDIS_USER'),
			password: this.configService.get<string>('REDIS_PASSWORD'),
			host: this.configService.getOrThrow<string>('REDIS_HOST'),
			port: this.configService.getOrThrow<number>('REDIS_PORT'),
			maxRetriesPerRequest: 5,
			enableOfflineQueue: true
		});
	}

	public async onModuleInit() {
		this.redis.on('error', (error) => {
			this.logger.error(
				'Redis connection failed: ',
				error.message ?? error
			);
		});
	}

	public async onModuleDestroy() {
		await this.redis.quit();
	}

	public async isBlacklisted(token?: string): Promise<boolean> {
		if (!token) {
			return false;
		}

		const exists = await this.redis.exists(this.key(token));

		return exists === 1;
	}

	private key(token: string): string {
		const hash = createHash('sha256').update(token).digest('hex');

		return `${this.keyPrefix}${hash}`;
	}
}
