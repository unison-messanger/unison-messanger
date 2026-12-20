import {
	Body,
	Controller,
	Delete,
	Get,
	Header,
	HttpCode,
	HttpStatus,
	Param,
	Patch,
	Post,
	Query,
	ServiceUnavailableException,
	UseGuards
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RpcStatus } from '@unison-messanger/common';
import { lastValueFrom, throwError, timeout } from 'rxjs';
import { AccountAccessClient } from 'src/shared/account-access/account-access.client';
import { CurrentUser, JwtAuthGuard, type JwtPayload } from 'src/shared/auth';

import { UsersClientGrpc } from '../users/users.grpc';

import { AdminGuard, BearerAccessToken } from './moderation.access';
import {
	AccountQueryDto,
	AuditQueryDto,
	ChangeAccountDto,
	CreateReportDto,
	ReportQueryDto,
	ReviewReportDto
} from './moderation.dto';
import { ModerationHealthService } from './moderation.health';

@ApiTags('Reports')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('reports')
export class ReportsController {
	public constructor(private readonly accounts: AccountAccessClient) {}

	@Post()
	public create(
		@BearerAccessToken() accessToken: string,
		@Body() request: CreateReportDto
	) {
		return this.accounts.request(
			this.accounts.service.createReport({ accessToken, ...request })
		);
	}
}

@ApiTags('Moderation')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, AdminGuard)
@Controller('admin')
export class ModerationController {
	public constructor(
		private readonly accounts: AccountAccessClient,
		private readonly users: UsersClientGrpc,
		private readonly health: ModerationHealthService
	) {}

	@Get('me')
	@Header('Cache-Control', 'no-store')
	public me(@CurrentUser() user: JwtPayload) {
		return { id: user.userId };
	}

	@Get('accounts')
	@Header('Cache-Control', 'no-store')
	public async listAccounts(
		@BearerAccessToken() accessToken: string,
		@Query() query: AccountQueryDto
	) {
		const response = await this.accounts.request(
			this.accounts.service.listAccounts({
				accessToken,
				cursor: query.cursor,
				query: query.q
			})
		);
		return {
			accounts: response.accounts ?? [],
			nextCursor: response.nextCursor ?? ''
		};
	}

	@Patch('accounts/:id')
	@HttpCode(HttpStatus.NO_CONTENT)
	public async changeAccount(
		@BearerAccessToken() accessToken: string,
		@Param('id') userId: string,
		@Body() request: ChangeAccountDto
	) {
		await this.accounts.request(
			this.accounts.service.changeAccount({
				accessToken,
				userId,
				action: request.action
			})
		);
	}

	@Delete('accounts/:id')
	@HttpCode(HttpStatus.NO_CONTENT)
	public async deleteAccount(
		@BearerAccessToken() accessToken: string,
		@Param('id') userId: string
	) {
		// Auth checks the administrator and protected target before any data
		// is removed. An interrupted deletion can resume from the blocked state.
		await this.accounts.request(
			this.accounts.service.changeAccount({
				accessToken,
				userId,
				action: 'block'
			})
		);
		try {
			const result = await lastValueFrom(
				this.users.deleteProfile({ userId }).pipe(
					timeout({
						first: 30_000,
						with: () =>
							throwError(
								() =>
									new ServiceUnavailableException(
										'Profile cleanup timed out'
									)
							)
					})
				)
			);
			if (!result?.ok) {
				throw new ServiceUnavailableException('Profile cleanup failed');
			}
		} catch (error: unknown) {
			// A user may never have finished registration, or a previous
			// attempt may have completed cleanup but not the final Auth call.
			if (
				!(
					typeof error === 'object' &&
					error !== null &&
					'code' in error &&
					error.code === RpcStatus.NOT_FOUND
				)
			)
				throw error;
		}
		await this.accounts.request(
			this.accounts.service.changeAccount({
				accessToken,
				userId,
				action: 'delete'
			})
		);
	}

	@Get('reports')
	@Header('Cache-Control', 'no-store')
	public async listReports(
		@BearerAccessToken() accessToken: string,
		@Query() query: ReportQueryDto
	) {
		const response = await this.accounts.request(
			this.accounts.service.listReports({
				accessToken,
				cursor: query.cursor,
				pendingOnly: query.pending === 'true'
			})
		);
		return {
			reports: response.reports ?? [],
			nextCursor: response.nextCursor ?? ''
		};
	}

	@Patch('reports/:id')
	@HttpCode(HttpStatus.NO_CONTENT)
	public async reviewReport(
		@BearerAccessToken() accessToken: string,
		@Param('id') reportId: string,
		@Body() request: ReviewReportDto
	) {
		await this.accounts.request(
			this.accounts.service.reviewReport({
				accessToken,
				reportId,
				outcome: request.outcome
			})
		);
	}

	@Get('audit')
	@Header('Cache-Control', 'no-store')
	public async listAudit(
		@BearerAccessToken() accessToken: string,
		@Query() query: AuditQueryDto
	) {
		const response = await this.accounts.request(
			this.accounts.service.listAuditEvents({
				accessToken,
				cursor: query.cursor
			})
		);
		return {
			events: response.events ?? [],
			nextCursor: response.nextCursor ?? ''
		};
	}

	@Get('health')
	@Header('Cache-Control', 'no-store')
	public healthOverview() {
		return this.health.check();
	}
}
