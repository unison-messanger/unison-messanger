import {
	BadGatewayException,
	HttpException,
	Injectable,
	InternalServerErrorException
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { UserProfile } from '@unison-messanger/contracts/gen/users';

@Injectable()
export class UsersHttpClient {
	public constructor(private readonly configService: ConfigService) {}

	public async uploadAvatar(
		userId: string,
		file: Express.Multer.File
	): Promise<UserProfile> {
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
				body: form,
				signal: AbortSignal.timeout(7000)
			});
		} catch {
			throw new InternalServerErrorException(
				'Failed to reach users-service'
			);
		}

		const body: unknown = await response.json().catch(() => null);

		if (!response.ok) {
			const message = (body as { message?: unknown } | null)?.message;
			throw new HttpException(
				typeof message === 'string' ? message : 'Upload failed',
				response.status
			);
		}

		const profile = body as Partial<UserProfile> | null;
		if (profile?.id !== userId || !Array.isArray(profile.avatars)) {
			throw new BadGatewayException('Invalid users-service profile');
		}
		return profile as UserProfile;
	}
}
