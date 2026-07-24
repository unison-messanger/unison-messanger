import { AllConfigs } from '@/config';
import {
	Injectable,
	Logger,
	OnModuleDestroy,
	OnModuleInit
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

@Injectable()
export class RedisService
	extends Redis
	implements OnModuleInit, OnModuleDestroy
{
	private readonly logger = new Logger(RedisService.name);

	public constructor(private readonly configService: ConfigService<AllConfigs>) {
		super({
			username: configService.get('redis.user', { infer: true }),
			password: configService.get('redis.password', { infer: true }),
			host: configService.get('redis.host', { infer: true }),
			port: configService.get('redis.port', { infer: true }),
			maxRetriesPerRequest: 5,
			enableOfflineQueue: true
		});
	}

	public async onModuleInit() {
		const start = Date.now();

		this.logger.log('Initializing Redis connection...');

		this.on('connect', () => {
			this.logger.log('Redis is connecting...');
		});

		this.on('ready', () => {
			const ms = Date.now() - start;
			this.logger.log(`Redis connection succeed in: ${ms} ms`);
		});

		this.on('error', (error) => {
			this.logger.error('Redis connection failed: ', {
				error: error.message ?? error
			});
		});

		this.on('close', () => {
			this.logger.warn('Redis connection was closed');
		});

		this.on('reconnecting', () => {
			this.logger.log('Redis is reconnecting...');
		});
	}

	public async onModuleDestroy() {
        this.logger.log('Closing Redis connection...');

        try {
            await this.quit();

            this.logger.log('Redis connection was closed');
        } catch (error) {
            this.logger.error('Error closing Redis connection: ', error)
        }
    }
}
