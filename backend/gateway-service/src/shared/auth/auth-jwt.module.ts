import { Global, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';

import { AccountAccessModule } from '../account-access/account-access.module';

import { JwtStrategy } from './jwt.strategy';

@Global()
@Module({
	imports: [
		AccountAccessModule,
		PassportModule.register({ defaultStrategy: 'jwt' }),
		JwtModule.registerAsync({
			imports: [ConfigModule],
			useFactory: (configService: ConfigService) => ({
				secret: configService.getOrThrow<string>('JWT_SECRET')
			}),
			inject: [ConfigService]
		})
	],
	providers: [JwtStrategy],
	exports: [PassportModule, JwtModule]
})
export class AuthJwtModule {}
