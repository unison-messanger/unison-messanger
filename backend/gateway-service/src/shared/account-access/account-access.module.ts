import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { PROTO_PATHS } from '@unison-messanger/contracts';
import { MODERATION_V1_PACKAGE_NAME } from '@unison-messanger/contracts/gen/moderation/v1/moderation';

import { AccountAccessClient } from './account-access.client';

@Module({
	imports: [
		ClientsModule.registerAsync([
			{
				name: 'MODERATION_PACKAGE',
				imports: [ConfigModule],
				inject: [ConfigService],
				useFactory: (config: ConfigService) => ({
					transport: Transport.GRPC,
					options: {
						package: MODERATION_V1_PACKAGE_NAME,
						protoPath: PROTO_PATHS.MODERATION,
						url: config.getOrThrow<string>('AUTH_GRPC_URL')
					}
				})
			}
		])
	],
	providers: [AccountAccessClient],
	exports: [AccountAccessClient]
})
export class AccountAccessModule {}
