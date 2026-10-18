import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModuleOptions, JwtModule as NestJwtModule } from '@nestjs/jwt';

import { JwtService } from './jwt.service';

@Module({
	imports: [
		NestJwtModule.registerAsync({
			imports: [ConfigModule],
			inject: [ConfigService],
			useFactory: (configService: ConfigService) =>
				({
					secret: configService.get<string>('JWT_ACCESS_SECRET'),
					signOptions: {
						expiresIn: configService.get<string>(
							'JWT_ACCESS_EXPIRES_IN',
							'15m'
						)
					}
				}) as JwtModuleOptions
		})
	],
	providers: [JwtService],
	exports: [JwtService, NestJwtModule]
})
export class JwtModule {}
