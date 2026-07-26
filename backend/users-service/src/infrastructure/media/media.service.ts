import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RpcException } from '@nestjs/microservices';
import { RpcStatus } from '@unison-messanger/common';

import type { AllConfigs } from '@/config';

import type { MediaUploadResult } from './media.types';

@Injectable()
export class MediaService {
	private readonly logger = new Logger(MediaService.name);

	public constructor(
		private readonly configService: ConfigService<AllConfigs>
	) {}

	public async upload(
		key: string,
		file: Express.Multer.File
	): Promise<MediaUploadResult> {
		const baseUrl = this.configService.get('media.baseUrl', { infer: true });
		const form = new FormData();

		form.append(
			'file',
			new Blob([new Uint8Array(file.buffer)], {
				type: file.mimetype || 'application/octet-stream'
			}),
			file.originalname
		);
		form.append('key', key);

		let response: Response;

		try {
			response = await fetch(`${baseUrl}/files`, {
				method: 'POST',
				body: form
			});
		} catch (error) {
			this.logger.error('Failed to reach media-service', error);
			throw new RpcException({
				code: RpcStatus.UNAVAILABLE,
				message: 'Media service unavailable'
			});
		}

		if (!response.ok) {
			const body = await response.text();
			this.logger.error(
				`media-service upload failed: ${response.status} ${body}`
			);
			throw new RpcException({
				code: RpcStatus.INTERNAL,
				message: 'Failed to upload file'
			});
		}

		return (await response.json()) as MediaUploadResult;
	}

	public async delete(key: string): Promise<void> {
		const baseUrl = this.configService.get('media.baseUrl', { infer: true });

		let response: Response;

		try {
			response = await fetch(`${baseUrl}/files/${key}`, {
				method: 'DELETE'
			});
		} catch (error) {
			this.logger.error('Failed to reach media-service', error);
			throw new RpcException({
				code: RpcStatus.UNAVAILABLE,
				message: 'Media service unavailable'
			});
		}

		if (!response.ok && response.status !== 404) {
			const body = await response.text();
			this.logger.error(
				`media-service delete failed: ${response.status} ${body}`
			);
			throw new RpcException({
				code: RpcStatus.INTERNAL,
				message: 'Failed to delete file'
			});
		}
	}
}
