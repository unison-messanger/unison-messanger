import {
	BadRequestException,
	Body,
	Controller,
	Delete,
	Get,
	HttpCode,
	HttpStatus,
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
import { CurrentUser, JwtAuthGuard, type JwtPayload } from 'src/shared/auth';
import { assertAvatarImage, avatarFileFilter } from 'src/shared/utils';

import { UpdateProfileRequest } from './dto';
import { CreateProfileRequest } from './dto/requests/create-profile.request';
import { UsersClientGrpc } from './users.grpc';
import { UsersHttpClient } from './users.http';

@Controller('users')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
export class UsersController {
	public constructor(
		private readonly client: UsersClientGrpc,
		private readonly httpClient: UsersHttpClient
	) {}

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
	@HttpCode(HttpStatus.OK)
	public async searchUsers(
		@CurrentUser() user: JwtPayload,
		@Query('q') query = '',
		@Query('limit') limit?: string
	) {
		const parsedLimit = limit ? Number(limit) : 20;

		return lastValueFrom(
			this.client.searchUsers({
				userId: user.userId,
				query,
				limit: Number.isFinite(parsedLimit) ? parsedLimit : 20
			})
		);
	}

	@ApiOperation({
		summary: 'Get current user profile',
		description:
			'Returns the profile of the authenticated user. Returns 404 if profile is not created yet'
	})
	@Get('me')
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
	public async listContacts(
		@CurrentUser() user: JwtPayload,
		@Query('cursor') cursor = ''
	) {
		if (typeof cursor !== 'string' || cursor.length > 128) {
			throw new BadRequestException('Invalid contact cursor');
		}
		const response = await lastValueFrom(
			this.client.listContacts({ userId: user.userId, cursor })
		);
		return {
			items: response.items ?? [],
			nextCursor: response.nextCursor ?? ''
		};
	}

	@Put('me/contacts/:id')
	public async saveContact(
		@CurrentUser() user: JwtPayload,
		@Param('id') contactUserId: string
	) {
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
	@HttpCode(HttpStatus.OK)
	public async getUser(
		@CurrentUser() user: JwtPayload,
		@Param('id') id: string
	) {
		return lastValueFrom(
			this.client.getUser({ userId: id, viewerUserId: user.userId })
		);
	}

	@ApiOperation({
		summary: 'Create user profile',
		description:
			'Creates a profile after OTP verification. Optionally accepts a JPEG/PNG/WebP/GIF avatar. Returns 409 if profile already exists'
	})
	@ApiConsumes('multipart/form-data')
	@ApiBody({ type: CreateProfileRequest })
	@Post('me')
	@HttpCode(HttpStatus.CREATED)
	@UseInterceptors(
		FileInterceptor('file', {
			fileFilter: avatarFileFilter
		})
	)
	public async createProfile(
		@CurrentUser() user: JwtPayload,
		@Body() dto: CreateProfileRequest,
		@UploadedFile() file?: Express.Multer.File
	) {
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

		assertAvatarImage(file);

		return this.httpClient.uploadAvatar(user.userId, file);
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
	@UseInterceptors(
		FileInterceptor('file', {
			fileFilter: avatarFileFilter
		})
	)
	public async uploadAvatar(
		@CurrentUser() user: JwtPayload,
		@UploadedFile() file?: Express.Multer.File
	) {
		if (!file) {
			throw new BadRequestException('file is required');
		}

		assertAvatarImage(file);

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
