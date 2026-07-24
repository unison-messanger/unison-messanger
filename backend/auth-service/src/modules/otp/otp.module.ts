import { Module } from '@nestjs/common';
import { OtpService } from './otp.service';
import { RedisService } from '@/infrastructure/redis/redis.service';

@Module({
  providers: [RedisService, OtpService],
})
export class OtpModule {}
