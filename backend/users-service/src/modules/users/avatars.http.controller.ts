import {
	BadRequestException,
	Controller,
	Headers,
	HttpException,
	HttpStatus,
	Post,
	UploadedFile,
	UseInterceptors
} from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { FileInterceptor } from '@nestjs/platform-express';

import { UsersService } from './users.service';
import { assertAvatarImageHttp, avatarFileFilter } from './avatar-file';

@Controller('avatars')
export class AvatarsHttpController {
	public constructor(private readonly usersService: UsersService) {}

	@Post()
	@UseInterceptors(
		FileInterceptor('file', {
			fileFilter: avatarFileFilter
		})
	)
	public async upload(
		@Headers('x-user-id') userId: string,
		@UploadedFile() file?: Express.Multer.File
	) {
		if (!userId) {
			throw new BadRequestException('x-user-id header is required');
		}

		if (!file) {
			throw new BadRequestException('file is required');
		}

		assertAvatarImageHttp(file);

		try {
			return await this.usersService.uploadAvatar(userId, file);
		} catch (error) {
			if (error instanceof RpcException) {
				const payload = error.getError() as {
					code?: number;
					message?: string;
				};

				throw new HttpException(
					payload.message || 'Upload failed',
					this.rpcToHttp(payload.code)
				);
			}

			throw error;
		}
	}

	private rpcToHttp(code?: number): number {
		switch (code) {
			case 3:
				return HttpStatus.BAD_REQUEST;
			case 5:
				return HttpStatus.NOT_FOUND;
			case 8:
				return HttpStatus.TOO_MANY_REQUESTS;
			case 14:
				return HttpStatus.SERVICE_UNAVAILABLE;
			default:
				return HttpStatus.INTERNAL_SERVER_ERROR;
		}
	}
}
