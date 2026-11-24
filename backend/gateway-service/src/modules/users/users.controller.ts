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

import { CurrentUser, JwtAuthGuard, type JwtPayload } from '../../shared/auth';
import {
	assertAvatarImage,
	avatarFileFilter,
	MAX_AVATAR_SIZE
} from '../../shared/utils';

import {
	CreateProfileRequest,
	UpdateProfileRequest,
	UpdateSettingsRequest
} from './dto';
import { UsersClientGrpc } from './users.grpc';

const avatarUpload = FileInterceptor('file', {
	fileFilter: avatarFileFilter,
	// Busboy treats a file exactly at its limit as truncated.
	limits: { fileSize: MAX_AVATAR_SIZE + 1 }
});

@Controller('users')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
export class UsersController {
	public constructor(private readonly client: UsersClientGrpc) {}

	@ApiOperation({
		summary: 'Search users',
		description:
			'Finds user profiles by username or display name. Excludes the current user'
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
		return lastValueFrom(this.client.getUser({ userId: user.userId }));
	}

	@ApiOperation({ summary: 'Get current user settings' })
	@Get('me/settings')
	public async getSettings(@CurrentUser() user: JwtPayload) {
		return lastValueFrom(this.client.getSettings({ userId: user.userId }));
	}

	@ApiOperation({ summary: 'Update current user settings' })
	@Patch('me/settings')
	public async updateSettings(
		@CurrentUser() user: JwtPayload,
		@Body() dto: UpdateSettingsRequest
	) {
		return lastValueFrom(
			this.client.updateSettings({ ...dto, userId: user.userId })
		);
	}

	@ApiOperation({
		summary: 'Get user profile by id',
		description:
			'Returns the profile of a user by id. Returns 404 if profile is not found'
	})
	@Get(':id')
	@HttpCode(HttpStatus.OK)
	public async getUser(@Param('id') id: string) {
		return lastValueFrom(this.client.getUser({ userId: id }));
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
	@UseInterceptors(avatarUpload)
	public async createProfile(
		@CurrentUser() user: JwtPayload,
		@Body() dto: CreateProfileRequest,
		@UploadedFile() file?: Express.Multer.File
	) {
		if (file) {
			assertAvatarImage(file);
		}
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

		return this.sendAvatar(user.userId, file);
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
				bio: dto.bio
			})
		);
	}

	@ApiOperation({
		summary: 'Upload avatar',
		description:
			'Uploads a JPEG/PNG/WebP/GIF avatar. The last entry in avatars is the current avatar'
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
	@UseInterceptors(avatarUpload)
	public async uploadAvatar(
		@CurrentUser() user: JwtPayload,
		@UploadedFile() file?: Express.Multer.File
	) {
		if (!file) {
			throw new BadRequestException('file is required');
		}

		assertAvatarImage(file);
		return this.sendAvatar(user.userId, file);
	}

	@ApiOperation({
		summary: 'Delete avatar',
		description:
			'Deletes an avatar and returns the updated profile with avatars ordered from oldest to newest'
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

	private sendAvatar(userId: string, file: Express.Multer.File) {
		return lastValueFrom(
			this.client.uploadAvatar({
				userId,
				content: file.buffer,
				filename: file.originalname,
				mimeType: file.mimetype
			})
		);
	}
}
