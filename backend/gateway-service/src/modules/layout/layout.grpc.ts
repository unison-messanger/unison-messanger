import {
	BadGatewayException,
	GatewayTimeoutException,
	Inject,
	Injectable,
	OnModuleInit
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ClientGrpc } from '@nestjs/microservices';
import {
	type GetLayoutRequest,
	type GetLayoutResponse,
	LAYOUT_SERVICE_NAME,
	type LayoutServiceClient,
	Screen
} from '@unison-messanger/contracts/gen/layout/v1/layout';
import { firstValueFrom, throwError, timeout } from 'rxjs';

@Injectable()
export class LayoutClientGrpc implements OnModuleInit {
	private layoutService: LayoutServiceClient;
	private readonly timeoutMs: number;

	public constructor(
		@Inject('LAYOUT_PACKAGE') private readonly client: ClientGrpc,
		config: ConfigService
	) {
		this.timeoutMs = Number(config.get('LAYOUT_GRPC_TIMEOUT_MS', 3000));
		if (
			!Number.isInteger(this.timeoutMs) ||
			this.timeoutMs <= 0 ||
			this.timeoutMs > 2_147_483_647
		) {
			throw new Error(
				'LAYOUT_GRPC_TIMEOUT_MS must be a positive integer'
			);
		}
	}

	public onModuleInit() {
		this.layoutService =
			this.client.getService<LayoutServiceClient>(LAYOUT_SERVICE_NAME);
	}

	public async getLayout(
		request: GetLayoutRequest
	): Promise<GetLayoutResponse> {
		const response = await firstValueFrom(
			this.layoutService.getLayout(request).pipe(
				timeout({
					first: this.timeoutMs,
					with: () =>
						throwError(
							() =>
								new GatewayTimeoutException(
									'Layout service timed out'
								)
						)
				})
			)
		);

		if (
			response.schemaVersion !== request.schemaVersion ||
			!response.revision ||
			!['ru', 'en'].includes(response.locale) ||
			(request.screen === Screen.SCREEN_AUTH &&
				(!response.auth || response.home)) ||
			(request.screen === Screen.SCREEN_HOME &&
				(!response.home || response.auth))
		) {
			throw new BadGatewayException('Invalid layout service response');
		}

		return response;
	}
}
