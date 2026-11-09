import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { PROTO_PATHS } from '@unison-messanger/contracts';
import { LAYOUT_V1_PACKAGE_NAME } from '@unison-messanger/contracts/gen/layout/v1/layout';

import { LayoutController } from './layout.controller';
import { LayoutClientGrpc } from './layout.grpc';

@Module({
	imports: [
		ConfigModule,
		ClientsModule.registerAsync([
			{
				name: 'LAYOUT_PACKAGE',
				imports: [ConfigModule],
				inject: [ConfigService],
				useFactory: (config: ConfigService) => ({
					transport: Transport.GRPC,
					options: {
						package: LAYOUT_V1_PACKAGE_NAME,
						protoPath: PROTO_PATHS.LAYOUT,
						url: config.get<string>(
							'LAYOUT_GRPC_URL',
							'127.0.0.1:50053'
						)
					}
				})
			}
		])
	],
	controllers: [LayoutController],
	providers: [LayoutClientGrpc]
})
export class LayoutModule {}
