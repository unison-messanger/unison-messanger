import { Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { RpcStatus } from '@unison-messanger/common';
import {
	LogoutRequest,
	LogoutResponse,
	RefreshRequest,
	RefreshResponse,
	SendOtpRequest,
	VerifyOtpRequest,
	VerifyOtpResponse
} from '@unison-messanger/contracts/gen/auth';

import { ITokenPayload } from '../../config/interfaces';
import { MessagingService } from '../../infrastructure/messaging/messaging.service';
import { JwtService } from '../jwt/jwt.service';
import { OtpService } from '../otp/otp.service';

import { AuthRepository } from './auth.repository';
import { TokenBlacklistService } from './token-blacklist.service';

@Injectable()
export class AuthService {
	public constructor(
		private readonly authRepo: AuthRepository,
		private readonly otpService: OtpService,
		private readonly jwtService: JwtService,
		private readonly messagingService: MessagingService,
		private readonly tokenBlacklistService: TokenBlacklistService
	) {}

	public async sendOtp(data: SendOtpRequest) {
		const { phone, region } = data;

		let account = await this.authRepo.findByPhone(phone);

		if (!account) {
			account = await this.authRepo.create({
				phone,
				region
			});
		}

		const code = await this.otpService.send(phone);
		console.log('CODE: ', code);

		if (!code) {
			throw new RpcException({
				code: RpcStatus.INTERNAL,
				details: 'Failed to send verification code'
			});
		}

		console.debug('OTP CODE: ', code);

		await this.messagingService.otpRequested({
			phone,
			code
		});

		return { ok: true };
	}

	public async verifyOtp(data: VerifyOtpRequest): Promise<VerifyOtpResponse> {
		const { phone, code } = data;

		await this.otpService.verify(phone, code);

		const account = await this.authRepo.findByPhone(phone);

		if (!account)
			throw new RpcException({
				code: RpcStatus.NOT_FOUND,
				details: 'Account not found'
			});

		if (!account.isPhoneVerified)
			await this.authRepo.update(account.id, { isPhoneVerified: true });

		const payload: ITokenPayload = {
			userId: account.id,
			phone: account.phone
		};

		return {
			accessToken: this.jwtService.generateToken('access', payload),
			refreshToken: this.jwtService.generateToken('refresh', payload)
		};
	}

	public async refresh(data: RefreshRequest): Promise<RefreshResponse> {
		const { refreshToken } = data;

		if (!refreshToken) {
			throw new RpcException({
				code: RpcStatus.UNAUTHENTICATED,
				details: 'Refresh token is required'
			});
		}

		try {
			if (await this.tokenBlacklistService.isBlacklisted(refreshToken)) {
				throw new RpcException({
					code: RpcStatus.UNAUTHENTICATED,
					details: 'Refresh token has been revoked'
				});
			}

			const result = this.jwtService.verifyToken(refreshToken);

			const account = await this.authRepo.findByPhone(result.phone);

			if (account.id !== result.userId)
				throw new RpcException({
					code: RpcStatus.UNAUTHENTICATED,
					details: `Token does not belong to user: ${account.id}:${account.phone}`
				});

			const payload: ITokenPayload = {
				userId: result.userId,
				phone: result.phone
			};

			const accessToken = this.jwtService.generateToken('access', payload);
			const newRefreshToken = this.jwtService.generateToken(
				'refresh',
				payload
			);

			await this.tokenBlacklistService.blacklist(refreshToken);

			return {
				accessToken,
				refreshToken: newRefreshToken
			};
		} catch (error) {
			if (error instanceof RpcException) {
				throw error;
			}

			throw new RpcException({
				code: RpcStatus.UNAUTHENTICATED,
				details: 'Invalid refresh token'
			});
		}
	}

	public async logout(data: LogoutRequest): Promise<LogoutResponse> {
		await Promise.all([
			this.tokenBlacklistService.blacklist(data.accessToken),
			this.tokenBlacklistService.blacklist(data.refreshToken)
		]);

		return { ok: true };
	}
}
