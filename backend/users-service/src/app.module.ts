import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { databaseEnv, grpcEnv, httpEnv, mediaEnv } from './config';
import { HealthController } from './health.controller';
import { MediaModule } from './infrastructure/media/media.module';
import { PrismaModule } from './infrastructure/prisma/prisma.module';
import { UsersModule } from './modules/users/users.module';

@Module({
	imports: [
		ConfigModule.forRoot({
			isGlobal: true,
			load: [grpcEnv, databaseEnv, httpEnv, mediaEnv]
		}),
		PrismaModule,
		MediaModule,
		UsersModule
	],
	controllers: [HealthController]
})
export class AppModule {}
