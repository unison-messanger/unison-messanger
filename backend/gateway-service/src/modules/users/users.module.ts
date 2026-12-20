import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { PROTO_PATHS } from '@unison-messanger/contracts';
import { AccountAccessModule } from 'src/shared/account-access/account-access.module';

import { UsersController } from './users.controller';
import { UsersClientGrpc } from './users.grpc';
import { UsersHttpClient } from './users.http';

@Module({
	imports: [
		AccountAccessModule,
		ConfigModule.forRoot(),
		ClientsModule.registerAsync([
			{
				name: 'USERS_PACKAGE',
				useFactory: (configService: ConfigService) => ({
					transport: Transport.GRPC,
					options: {
						package: 'users.v1',
						protoPath: PROTO_PATHS.USERS,
						// Keep empty avatar and contact lists in the HTTP response.
						loader: { arrays: true },
						url: configService.getOrThrow<string>('USERS_GRPC_URL')
					}
				}),
				inject: [ConfigService]
			}
		])
	],
	controllers: [UsersController],
	providers: [UsersClientGrpc, UsersHttpClient],
	exports: [UsersClientGrpc]
})
export class UsersModule {}
