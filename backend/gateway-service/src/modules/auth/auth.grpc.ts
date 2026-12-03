import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import {
	AuthServiceClient,
	ListSessionsRequest,
	RevokeSessionRequest,
	LogoutRequest,
	ManageSecondFactorRequest,
	RefreshRequest,
	SendOtpRequest,
	VerifyOtpRequest
} from '@unison-messanger/contracts/gen/auth';

@Injectable()
export class AuthClientGrpc implements OnModuleInit {
	private authService: AuthServiceClient;

	public constructor(
		@Inject('AUTH_PACKAGE') private readonly client: ClientGrpc
	) {}

	public onModuleInit() {
		this.authService =
			this.client.getService<AuthServiceClient>('AuthService');
	}

	public sendOtp(request: SendOtpRequest) {
		return this.authService.sendOtp(request);
	}

	public verifyOtp(request: VerifyOtpRequest) {
		return this.authService.verifyOtp(request);
	}

	public manageSecondFactor(request: ManageSecondFactorRequest) {
		return this.authService.manageSecondFactor(request);
	}

	public listSessions(request: ListSessionsRequest) {
        return this.authService.listSessions(request);
    }

    public revokeSession(request: RevokeSessionRequest) {
        return this.authService.revokeSession(request);
    }

	public refresh(request: RefreshRequest) {
		return this.authService.refresh(request);
	}

	public logout(request: LogoutRequest) {
		return this.authService.logout(request);
	}
}
