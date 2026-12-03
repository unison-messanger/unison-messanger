import {
	Inject,
	Injectable,
	OnModuleInit,
	ServiceUnavailableException
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import {
	MODERATION_SERVICE_NAME,
	type ModerationServiceClient
} from '@unison-messanger/contracts/gen/moderation/v1/moderation';
import { lastValueFrom, Observable, throwError, timeout } from 'rxjs';

@Injectable()
export class AccountAccessClient implements OnModuleInit {
	public service!: ModerationServiceClient;

	public constructor(
		@Inject('MODERATION_PACKAGE') private readonly client: ClientGrpc
	) {}

	public onModuleInit() {
		this.service = this.client.getService<ModerationServiceClient>(
			MODERATION_SERVICE_NAME
		);
	}

	public request<Response>(
		response: Observable<Response>
	): Promise<Response> {
		return lastValueFrom(
			response.pipe(
				timeout({
					first: 3000,
					with: () =>
						throwError(
							() =>
								new ServiceUnavailableException(
									'Account service is unavailable'
								)
						)
				})
			)
		);
	}
}
