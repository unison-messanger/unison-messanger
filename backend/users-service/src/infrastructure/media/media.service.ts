import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RpcException } from '@nestjs/microservices';
import { RpcStatus } from '@unison-messanger/common';
import { createHmac, randomUUID } from 'node:crypto';

import type { AllConfigs } from '@/config';

import type { MediaUploadResult } from './media.types';

@Injectable()
export class MediaService {
	private readonly logger = new Logger(MediaService.name);

	public constructor(
		private readonly configService: ConfigService<AllConfigs>
	) {}

	public async upload(
		userId: string,
		key: string,
		file: Express.Multer.File
	): Promise<MediaUploadResult> {
		const baseUrl = this.configService.get('media.baseUrl', {
			infer: true
		});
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
				headers: {
					Authorization: `Bearer ${this.issueServiceTicket(userId)}`
				},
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

	public async delete(userId: string, key: string): Promise<void> {
		const baseUrl = this.configService.get('media.baseUrl', {
			infer: true
		});

		let response: Response;

		try {
			response = await fetch(`${baseUrl}/files/${key}`, {
				method: 'DELETE',
				signal: AbortSignal.timeout(10_000),
				headers: {
					Authorization: `Bearer ${this.issueServiceTicket(userId)}`
				}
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

	private issueServiceTicket(userId: string): string {
		const secret = this.configService.get('media.jwtSecret', {
			infer: true
		});
		const now = Math.floor(Date.now() / 1000);
		const header = base64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
		const payload = base64Url(
			JSON.stringify({
				userId,
				scope: 'media:service',
				iat: now,
				exp: now + 120,
				jti: randomUUID()
			})
		);
		const unsigned = `${header}.${payload}`;
		const signature = createHmac('sha256', secret)
			.update(unsigned)
			.digest('base64url');
		return `${unsigned}.${signature}`;
	}
}

function base64Url(value: string): string {
	return Buffer.from(value, 'utf8').toString('base64url');
}
