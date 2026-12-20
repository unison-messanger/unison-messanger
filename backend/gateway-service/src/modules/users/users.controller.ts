import {
	BadRequestException,
	Body,
	Controller,
	Delete,
	Get,
	Header,
	HttpCode,
	HttpException,
	HttpStatus,
	Logger,
	NotFoundException,
	Param,
	Patch,
	Post,
	Put,
	Query,
	UploadedFile,
	UseGuards,
	UseInterceptors
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
	ApiBearerAuth,
	ApiBody,
	ApiConsumes,
	ApiOperation,
	ApiQuery
} from '@nestjs/swagger';
import { lastValueFrom } from 'rxjs';
import { AccountAccessClient } from 'src/shared/account-access/account-access.client';
import { CurrentUser, JwtAuthGuard, type JwtPayload } from 'src/shared/auth';
import { assertAvatarImage, avatarUploadOptions } from 'src/shared/utils';

import { BearerAccessToken } from '../moderation/moderation.access';

import { UpdateProfileRequest } from './dto';
import { CreateProfileRequest } from './dto/requests/create-profile.request';
import { UsersClientGrpc } from './users.grpc';
import { UsersHttpClient } from './users.http';

@Controller('users')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
export class UsersController {
	private readonly logger = new Logger(UsersController.name);

	public constructor(
		private readonly client: UsersClientGrpc,
		private readonly httpClient: UsersHttpClient,
		private readonly accounts: AccountAccessClient
	) {}

	private async requireActive(accessToken: string, id: string) {
		const active = await this.accounts.activeAccountIds(accessToken, [id]);
		if (!active.has(id))
			throw new NotFoundException('User profile not found');
	}

	private async activeProfiles<T extends { id: string }>(
		accessToken: string,
		profiles: T[]
	) {
		const active = await this.accounts.activeAccountIds(
			accessToken,
			profiles.map(({ id }) => id)
		);
		return profiles.filter(({ id }) => active.has(id));
	}

	@ApiOperation({
		summary: 'Search users',
		description:
			'Finds discoverable profiles by user ID, username or display name. Excludes the current user'
	})
	@ApiQuery({ name: 'q', required: true, description: 'Search query' })
	@ApiQuery({
		name: 'limit',
		required: false,
		description: 'Max results (1-20, default 20)'
	})
	@Get('search')
	@Header('Cache-Control', 'no-store')
	@HttpCode(HttpStatus.OK)
	public async searchUsers(
		@CurrentUser() user: JwtPayload,
		@BearerAccessToken() accessToken: string,
		@Query('q') query = '',
		@Query('limit') limit?: string
	) {
		if (
			typeof query !== 'string' ||
			(limit !== undefined && typeof limit !== 'string')
		) {
			throw new BadRequestException('Invalid search parameters');
		}
		const parsedLimit = limit ? Number(limit) : 20;
		const count =
			Number.isInteger(parsedLimit) && parsedLimit > 0
				? Math.min(parsedLimit, 20)
				: 20;

		const response = await lastValueFrom(
			this.client.searchUsers({
				userId: user.userId,
				query,
				limit: 20
			})
		);
		const visible = await this.activeProfiles(
			accessToken,
			response.items ?? []
		);
		return { items: visible.slice(0, count) };
	}

	@ApiOperation({
		summary: 'Get current user profile',
		description:
			'Returns the profile of the authenticated user. Returns 404 if profile is not created yet'
	})
	@Get('me')
	@Header('Cache-Control', 'no-store')
	@HttpCode(HttpStatus.OK)
	public async getMe(@CurrentUser() user: JwtPayload) {
		return lastValueFrom(
			this.client.getUser({
				userId: user.userId,
				viewerUserId: user.userId
			})
		);
	}

	@Get('me/contacts')
	@Header('Cache-Control', 'no-store')
	public async listContacts(
		@CurrentUser() user: JwtPayload,
		@BearerAccessToken() accessToken: string,
		@Query('cursor') cursor = ''
	) {
		if (typeof cursor !== 'string' || cursor.length > 128) {
			throw new BadRequestException('Invalid contact cursor');
		}
		const response = await lastValueFrom(
			this.client.listContacts({ userId: user.userId, cursor })
		);
		return {
			items: await this.activeProfiles(accessToken, response.items ?? []),
			// The cursor belongs to the underlying page, even if all entries were filtered.
			nextCursor: response.nextCursor ?? ''
		};
	}

	@Put('me/contacts/:id')
	public async saveContact(
		@CurrentUser() user: JwtPayload,
		@BearerAccessToken() accessToken: string,
		@Param('id') contactUserId: string
	) {
		await this.requireActive(accessToken, contactUserId);
		return lastValueFrom(
			this.client.setContact({
				userId: user.userId,
				contactUserId,
				saved: true
			})
		);
	}

	@Delete('me/contacts/:id')
	@HttpCode(HttpStatus.NO_CONTENT)
	public async removeContact(
		@CurrentUser() user: JwtPayload,
		@Param('id') contactUserId: string
	) {
		await lastValueFrom(
			this.client.setContact({
				userId: user.userId,
				contactUserId,
				saved: false
			})
		);
	}

	@ApiOperation({
		summary: 'Get user profile by id',
		description:
			'Returns the profile of a user by id. Returns 404 if profile is not found'
	})
	@Get(':id')
	@Header('Cache-Control', 'no-store')
	@HttpCode(HttpStatus.OK)
	public async getUser(
		@CurrentUser() user: JwtPayload,
		@BearerAccessToken() accessToken: string,
		@Param('id') id: string
	) {
		if (user.userId !== id) await this.requireActive(accessToken, id);
		return lastValueFrom(
			this.client.getUser({ userId: id, viewerUserId: user.userId })
		);
	}

	@ApiOperation({
		summary: 'Create user profile',
		description:
			'Creates a profile after OTP verification. Accepts an optional JPEG/PNG/WebP/GIF avatar up to 32 MiB. If media storage is unavailable, the profile is created with avatarUploadFailed=true. Retry the upload at POST /users/me/avatars. Returns 409 if the profile already exists.'
	})
	@ApiConsumes('multipart/form-data')
	@ApiBody({ type: CreateProfileRequest })
	@Post('me')
	@HttpCode(HttpStatus.CREATED)
	@UseInterceptors(FileInterceptor('file', avatarUploadOptions))
	public async createProfile(
		@CurrentUser() user: JwtPayload,
		@Body() dto: CreateProfileRequest,
		@UploadedFile() file?: Express.Multer.File
	) {
		// Reject an invalid upload before creating the profile. A retry would
		// otherwise fail because the profile already exists.
		if (file) await assertAvatarImage(file);

		const profile = await lastValueFrom(
			this.client.createProfile({
				userId: user.userId,
				username: dto.username,
				displayName: dto.displayName,
				bio: dto.bio
			})
		);

		if (!file) {
			return profile;
		}

		try {
			return await this.httpClient.uploadAvatar(user.userId, file);
		} catch (error) {
			if (!(error instanceof HttpException) || error.getStatus() < 500) {
				throw error;
			}
			// Profile creation is already committed. A failed optional upload
			// must not strand the user on the registration form.
			this.logger.warn('Profile created without the requested avatar');
			return { ...profile, avatarUploadFailed: true };
		}
	}

	@ApiOperation({
		summary: 'Update current user profile',
		description: 'Updates profile fields of the authenticated user'
	})
	@Patch('me')
	@HttpCode(HttpStatus.OK)
	public async updateProfile(
		@CurrentUser() user: JwtPayload,
		@Body() dto: UpdateProfileRequest
	) {
		return lastValueFrom(
			this.client.updateProfile({
				userId: user.userId,
				username: dto.username,
				displayName: dto.displayName,
				bio: dto.bio,
				status: dto.status,
				discoverable: dto.discoverable,
				showStatus: dto.showStatus
			})
		);
	}

	@ApiOperation({
		summary: 'Upload avatar',
		description:
			'Uploads a JPEG/PNG/WebP/GIF avatar. The latest upload becomes the primary avatar'
	})
	@ApiConsumes('multipart/form-data')
	@ApiBody({
		schema: {
			type: 'object',
			properties: {
				file: {
					type: 'string',
					format: 'binary'
				}
			},
			required: ['file']
		}
	})
	@Post('me/avatars')
	@HttpCode(HttpStatus.CREATED)
	@UseInterceptors(FileInterceptor('file', avatarUploadOptions))
	public async uploadAvatar(
		@CurrentUser() user: JwtPayload,
		@UploadedFile() file?: Express.Multer.File
	) {
		if (!file) {
			throw new BadRequestException('file is required');
		}

		await assertAvatarImage(file);

		return this.httpClient.uploadAvatar(user.userId, file);
	}

	@ApiOperation({
		summary: 'Delete avatar',
		description:
			'Deletes an avatar. If it was primary, the latest remaining becomes primary'
	})
	@Delete('me/avatars/:avatarId')
	@HttpCode(HttpStatus.OK)
	public async deleteAvatar(
		@CurrentUser() user: JwtPayload,
		@Param('avatarId') avatarId: string
	) {
		return lastValueFrom(
			this.client.deleteAvatar({
				userId: user.userId,
				avatarId
			})
		);
	}

	@ApiOperation({
		summary: 'Delete current user profile',
		description: 'Deletes the profile of the authenticated user'
	})
	@Delete('me')
	@HttpCode(HttpStatus.OK)
	public async deleteProfile(@CurrentUser() user: JwtPayload) {
		return lastValueFrom(
			this.client.deleteProfile({ userId: user.userId })
		);
	}
}
