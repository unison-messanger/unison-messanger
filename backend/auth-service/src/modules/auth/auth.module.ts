import { Module } from '@nestjs/common';

import { RedisService } from '@/infrastructure/redis/redis.service';

import { JwtModule } from '../jwt/jwt.module';
import { JwtService } from '../jwt/jwt.service';
import { OtpService } from '../otp/otp.service';

import { AuthController } from './auth.controller';
import { AuthRepository } from './auth.repository';
import { AuthService } from './auth.service';
import { TokenBlacklistService } from './token-blacklist.service';

@Module({
	imports: [JwtModule],
	controllers: [AuthController],
	providers: [
		RedisService,
		AuthService,
		AuthRepository,
		OtpService,
		JwtService,
		TokenBlacklistService
	]
})
export class AuthModule {}
