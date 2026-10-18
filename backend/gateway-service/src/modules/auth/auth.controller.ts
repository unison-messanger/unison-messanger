import {
	Body,
	Controller,
	Headers,
	HttpCode,
	HttpStatus,
	Post,
	Req,
	Res
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { lastValueFrom } from 'rxjs';

import { AuthClientGrpc } from './auth.grpc';
import { SendOtpRequest } from './dto';
import { VerifyOtpRequest } from './dto/requests/verify-otp.request';

@Controller('auth')
export class AuthController {
	public constructor(
		private readonly client: AuthClientGrpc,
		private readonly configService: ConfigService
	) {}

	@ApiOperation({
		summary: 'Send Otp code',
		description:
			'Sends a verification code to the user by his national phone number'
	})
	@Post('otp/send')
	@HttpCode(HttpStatus.OK)
	public sendOtp(@Body() dto: SendOtpRequest) {
		return this.client.sendOtp(dto);
	}

	@ApiOperation({
		summary: 'Verify Otp code',
		description: 'Checks whether the Otp code is correct or not'
	})
	@Post('otp/verify')
	@HttpCode(HttpStatus.OK)
	public async verifyOtp(
		@Body() dto: VerifyOtpRequest,
		@Res({ passthrough: true }) res: Response
	) {
		const { accessToken, refreshToken } = await lastValueFrom(
			this.client.verifyOtp(dto)
		);

		const isProduction = this.configService.getOrThrow<string>('NODE_ENV') === 'production';

		res.cookie('refreshToken', refreshToken, {
			httpOnly: true,
			secure: isProduction,
			// domain: this.configService.getOrThrow<string>('COOKIES_DOMAIN'),
			sameSite: isProduction ? 'lax' : 'lax',
			maxAge: 30 * 24 * 60 * 60 * 1000,
			path: '/'
		});

		return { accessToken };
	}

	@ApiOperation({
		summary: 'Refresh access token',
		description: 'Renews access and refresh tokens'
	})
	@Post('refresh')
	@HttpCode(HttpStatus.OK)
	public async refresh(
		@Req() req: Request,
		@Res({ passthrough: true }) res: Response
	) {
		const refreshToken = req.cookies?.refreshToken;

		const { accessToken, refreshToken: newRefreshToken } =
			await lastValueFrom(this.client.refresh({ refreshToken }));

		res.cookie('refreshToken', newRefreshToken, {
			httpOnly: true,
			secure:
				this.configService.getOrThrow<string>('NODE_ENV') !==
				'development',
			domain: this.configService.getOrThrow<string>('COOKIES_DOMAIN'),
			sameSite: 'lax',
			maxAge: 30 * 24 * 60 * 60 * 1000
		});

		return { accessToken };
	}

	@ApiOperation({
		summary: 'Logout',
		description:
			'Revokes access and refresh tokens (Redis blacklist) and clears the refresh cookie. Send Bearer access token.'
	})
	@ApiBearerAuth()
	@Post('logout')
	@HttpCode(HttpStatus.OK)
	public async logout(
		@Headers('authorization') authorization: string | undefined,
		@Req() req: Request,
		@Res({ passthrough: true }) res: Response
	) {
		const accessToken = authorization?.startsWith('Bearer ')
			? authorization.slice('Bearer '.length)
			: '';
		const refreshToken = req.cookies?.refreshToken ?? '';

		await lastValueFrom(
			this.client.logout({
				accessToken,
				refreshToken
			})
		);

		res.cookie('refreshToken', '', {
			httpOnly: true,
			secure:
				this.configService.getOrThrow<string>('NODE_ENV') !==
				'development',
			domain: this.configService.getOrThrow<string>('COOKIES_DOMAIN'),
			sameSite: 'lax',
			maxAge: 0
		});

		return { ok: true };
	}
}
