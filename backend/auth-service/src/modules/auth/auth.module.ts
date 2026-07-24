import { Module } from '@nestjs/common';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { AuthRepository } from './auth.repository';
import { OtpService } from '../otp/otp.service';
import { RedisService } from '@/infrastructure/redis/redis.service';
import { JwtService } from '../jwt/jwt.service';
import { JwtModule } from '../jwt/jwt.module';

@Module({
  imports: [JwtModule],
  controllers: [AuthController],
  providers: [RedisService, AuthService, AuthRepository, OtpService, JwtService],
})
export class AuthModule {}
