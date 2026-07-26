import {
	HttpException,
	Injectable,
	InternalServerErrorException
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class UsersHttpClient {
	public constructor(private readonly configService: ConfigService) {}

	public async uploadAvatar(userId: string, file: Express.Multer.File) {
		const baseUrl = this.configService.getOrThrow<string>('USERS_HTTP_URL');
		const form = new FormData();

		form.append(
			'file',
			new Blob([new Uint8Array(file.buffer)], {
				type: file.mimetype || 'application/octet-stream'
			}),
			file.originalname
		);

		let response: Response;

		try {
			response = await fetch(`${baseUrl}/avatars`, {
				method: 'POST',
				headers: {
					'x-user-id': userId
				},
				body: form
			});
		} catch {
			throw new InternalServerErrorException(
				'Failed to reach users-service'
			);
		}

		const body = await response.json().catch(() => ({
			message: 'Upload failed'
		}));

		if (!response.ok) {
			throw new HttpException(
				(body as { message?: string }).message || 'Upload failed',
				response.status
			);
		}

		return body;
	}
}
