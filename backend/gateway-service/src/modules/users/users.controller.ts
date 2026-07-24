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
	UploadedFile,
	UseGuards,
	UseInterceptors
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
	ApiBearerAuth,
	ApiBody,
	ApiConsumes,
	ApiOperation
} from '@nestjs/swagger';
import { lastValueFrom } from 'rxjs';
import {
	CurrentUser,
	JwtAuthGuard,
	type JwtPayload
} from 'src/shared/auth';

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
		summary: 'Get current user profile',
		description:
			'Returns the profile of the authenticated user. Returns 404 if profile is not created yet'
	})
	@Get('me')
	@HttpCode(HttpStatus.OK)
	public async getMe(@CurrentUser() user: JwtPayload) {
		return lastValueFrom(this.client.getMe({ userId: user.userId }));
	}

	@ApiOperation({
		summary: 'Create user profile',
		description:
			'Creates a profile after OTP verification. Returns 409 if profile already exists'
	})
	@Post('me')
	@HttpCode(HttpStatus.CREATED)
	public async createProfile(
		@CurrentUser() user: JwtPayload,
		@Body() dto: CreateProfileRequest
	) {
		return lastValueFrom(
			this.client.createProfile({
				userId: user.userId,
				username: dto.username,
				displayName: dto.displayName,
				bio: dto.bio
			})
		);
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
			'Uploads a new avatar. The latest upload becomes the primary avatar'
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
	@UseInterceptors(FileInterceptor('file'))
	public async uploadAvatar(
		@CurrentUser() user: JwtPayload,
		@UploadedFile() file?: Express.Multer.File
	) {
		if (!file) {
			throw new BadRequestException('file is required');
		}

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
