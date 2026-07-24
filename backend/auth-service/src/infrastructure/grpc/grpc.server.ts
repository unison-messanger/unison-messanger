import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { type MicroserviceOptions, Transport } from '@nestjs/microservices';

import type { AllConfigs } from '@/config';

import { grpcLoader, grpcPackagess, grpcProtoPaths } from './grpc.options';

export function createGrpcServer(
	app: INestApplication,
	config: ConfigService<AllConfigs>
) {
	const host = config.get('grpc.host', { infer: true });
	const port = config.get('grpc.port', { infer: true });

	const url = `${host}:${port}`;

	app.connectMicroservice<MicroserviceOptions>({
		transport: Transport.GRPC,
		options: {
			package: grpcPackagess,
			protoPath: grpcProtoPaths,
			url: url,
			loader: grpcLoader
		}
	});
}
