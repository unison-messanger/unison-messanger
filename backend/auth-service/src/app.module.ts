import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PassportModule } from '@nestjs/passport';

import { databaseEnv, grpcEnv, jwtEnv, redisEnv, rmqEnv } from './config';
import { MessagingModule } from './infrastructure/messaging/messaging.module';
import { PrismaModule } from './infrastructure/prisma/prisma.module';
import { RedisModule } from './infrastructure/redis/redis.module';
import { AuthModule } from './modules/auth/auth.module';
import { JwtModule } from './modules/jwt/jwt.module';
import { OtpModule } from './modules/otp/otp.module';

@Module({
	imports: [
		ConfigModule.forRoot({
			isGlobal: true,
			load: [grpcEnv, databaseEnv, redisEnv, jwtEnv, rmqEnv]
		}),
		PrismaModule,
		RedisModule,
		MessagingModule,
		AuthModule,
		OtpModule,
		PassportModule.register({ defaultStrategy: 'jwt' }),
		JwtModule,
		MessagingModule
	]
})
export class AppModule {}
