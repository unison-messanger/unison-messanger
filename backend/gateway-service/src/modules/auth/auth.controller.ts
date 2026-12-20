import {
	Body,
	Controller,
	Delete,
	Get,
	Header,
	Headers,
	HttpCode,
	HttpStatus,
	Param,
	ParseUUIDPipe,
	Post,
	Req,
	Res,
	UnauthorizedException,
	UseGuards
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { lastValueFrom } from 'rxjs';

import { JwtAuthGuard } from '../../shared/auth';

import { AuthClientGrpc } from './auth.grpc';
import { SendOtpRequest } from './dto';
import { ManageSecondFactorRequest } from './dto/requests/manage-second-factor.request';
import { VerifyOtpRequest } from './dto/requests/verify-otp.request';

function refreshCookie(req: Request): string {
	const value: unknown = req.cookies?.refreshToken;
	return typeof value === 'string' ? value : '';
}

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
	@Header('Cache-Control', 'no-store')
	@HttpCode(HttpStatus.OK)
	public async verifyOtp(
		@Body() dto: VerifyOtpRequest,
		@Headers('user-agent') userAgent: string | undefined,
		@Res({ passthrough: true }) res: Response
	) {
		const { accessToken, refreshToken, secondFactorChallenge } =
			await lastValueFrom(
				this.client.verifyOtp({
					phone: dto.phone ?? '',
					code: dto.code ?? '',
					challenge: dto.challenge,
					secondFactorCode: dto.secondFactorCode,
					userAgent: userAgent?.slice(0, 200)
				})
			);
		if (secondFactorChallenge) return { secondFactorChallenge };
		this.setRefreshCookie(res, refreshToken);
		return { accessToken };
	}

	@Get('security/second-factor')
	@UseGuards(JwtAuthGuard)
	@Header('Cache-Control', 'no-store')
	public secondFactorStatus(@Headers('authorization') authorization: string) {
		return this.client.manageSecondFactor({
			accessToken: authorization.slice(7),
			action: 'status',
			code: ''
		});
	}

	@Post('security/second-factor')
	@UseGuards(JwtAuthGuard)
	@Header('Cache-Control', 'no-store')
	@HttpCode(HttpStatus.OK)
	public manageSecondFactor(
		@Headers('authorization') authorization: string,
		@Body() dto: ManageSecondFactorRequest
	) {
		return this.client.manageSecondFactor({
			accessToken: authorization.slice(7),
			action: dto.action,
			code: dto.code ?? ''
		});
	}

	@Get('security/sessions')
	@UseGuards(JwtAuthGuard)
	@Header('Cache-Control', 'no-store')
	public listSessions(@Headers('authorization') authorization: string) {
		return this.client.listSessions({
			accessToken: authorization.slice(7)
		});
	}

	@Delete('security/sessions/:sessionId')
	@UseGuards(JwtAuthGuard)
	@HttpCode(HttpStatus.OK)
	public revokeSession(
		@Headers('authorization') authorization: string,
		@Param('sessionId', ParseUUIDPipe) sessionId: string
	) {
		return this.client.revokeSession({
			accessToken: authorization.slice(7),
			sessionId
		});
	}

	@ApiOperation({
		summary: 'Refresh access token',
		description: 'Renews access and refresh tokens'
	})
	@Post('refresh')
	@Header('Cache-Control', 'no-store')
	@HttpCode(HttpStatus.OK)
	public async refresh(
		@Req() req: Request,
		@Res({ passthrough: true }) res: Response
	) {
		const refreshToken = refreshCookie(req);
		if (!refreshToken)
			throw new UnauthorizedException('Missing refresh token');

		const { accessToken, refreshToken: newRefreshToken } =
			await lastValueFrom(this.client.refresh({ refreshToken }));

		this.setRefreshCookie(res, newRefreshToken);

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
		const refreshToken = refreshCookie(req);

		await lastValueFrom(
			this.client.logout({
				accessToken,
				refreshToken
			})
		);

		this.setRefreshCookie(res, '', 0);
		return { ok: true };
	}

	private setRefreshCookie(
		res: Response,
		token: string,
		maxAge = 30 * 24 * 60 * 60 * 1000
	) {
		res.cookie('refreshToken', token, {
			httpOnly: true,
			secure: this.configService.get<string>('NODE_ENV') === 'production',
			sameSite: 'lax',
			maxAge,
			path: '/'
		});
	}
}
