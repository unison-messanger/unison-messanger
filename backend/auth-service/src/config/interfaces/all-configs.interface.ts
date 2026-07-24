import { DatabaseConfig } from './database.interface';
import type { GrpcConfig } from './grpc.interface';
import { JwtConfig } from './jwt.intreface';
import { RedisConfig } from './redis.inerface';
import { RmqConfig } from './rmq.interface';

export interface AllConfigs {
	database: DatabaseConfig;
	redis: RedisConfig;
	rmq: RmqConfig;
	grpc: GrpcConfig;
	jwt: JwtConfig;
}
