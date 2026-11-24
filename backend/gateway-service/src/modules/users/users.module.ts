import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { PROTO_PATHS } from '@unison-messanger/contracts';

import { MAX_AVATAR_SIZE } from '../../shared/utils';

import { UsersController } from './users.controller';
import { UsersClientGrpc } from './users.grpc';

@Module({
	imports: [
		ConfigModule,
		ClientsModule.registerAsync([
			{
				name: 'USERS_PACKAGE',
				imports: [ConfigModule],
				useFactory: (configService: ConfigService) => ({
					transport: Transport.GRPC,
					options: {
						package: 'users.v1',
						protoPath: PROTO_PATHS.USERS,
						url: configService.getOrThrow<string>('USERS_GRPC_URL'),
						maxSendMessageLength: MAX_AVATAR_SIZE + (4 << 10),
						loader: { defaults: true }
					}
				}),
				inject: [ConfigService]
			}
		])
	],
	controllers: [UsersController],
	providers: [UsersClientGrpc]
})
export class UsersModule {}
