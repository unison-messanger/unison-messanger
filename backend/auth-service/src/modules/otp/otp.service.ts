import { Injectable, Logger } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { RpcStatus } from '@unison-messanger/common';
import { createHash } from 'crypto';

import { RedisService } from '@/infrastructure/redis/redis.service';

const OTP_TTL_SECONDS = 300;
const OTP_COOLDOWN_SECONDS = 60;

@Injectable()
export class OtpService {
	private readonly logger = new Logger(OtpService.name);

	public constructor(private readonly redisService: RedisService) {}

	public async send(phone: string) {
		const cooldownKey = `otp:cooldown:${phone}`;
		const cooldownSet = await this.redisService.set(
			cooldownKey,
			'1',
			'EX',
			OTP_COOLDOWN_SECONDS,
			'NX'
		);

		if (cooldownSet === null) {
			const retryAfter = await this.redisService.ttl(cooldownKey);

			throw new RpcException({
				code: RpcStatus.RESOURCE_EXHAUSTED,
				details: `OTP can be requested once per minute. Retry after ${Math.max(retryAfter, 1)} seconds`
			});
		}

		const { code, hash } = this.generateOtpCode();

		try {
			await this.redisService.set(
				`otp:${phone}`,
				hash,
				'EX',
				OTP_TTL_SECONDS
			);

			return code;
		} catch (error) {
			await this.redisService.del(cooldownKey);

			this.logger.error(
				`Failed to send verification code due to an error: ${error}`
			);

			throw new RpcException({
				code: RpcStatus.INTERNAL,
				details: 'Failed to send verification code'
			});
		}
	}

	public async verify(phone: string, code: string) {
		const storedHash = await this.redisService.get(`otp:${phone}`);

		if (!storedHash)
			throw new RpcException({
				code: RpcStatus.UNAUTHENTICATED,
				details: 'Invalid or expired code'
			});

		const incomingHash = createHash('sha256').update(code).digest('hex');

		if (storedHash !== incomingHash)
			throw new RpcException({
				code: RpcStatus.UNAUTHENTICATED,
				details: 'Invalid or expired code'
			});

		await this.redisService.del(`otp:${phone}`);
	}

	private generateOtpCode() {
		const code = Math.floor(100000 + Math.random() * 900000).toString();
		const hash = createHash('sha256').update(code).digest('hex');

		return { code, hash };
	}
}
