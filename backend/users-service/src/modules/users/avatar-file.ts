import { BadRequestException } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { RpcStatus } from '@unison-messanger/common';
import { extname } from 'path';
import type { Request } from 'express';

const ALLOWED_MIME_TYPES = new Set([
	'image/jpeg',
	'image/png',
	'image/webp',
	'image/gif'
]);

const ALLOWED_EXTENSIONS = new Set([
	'.jpg',
	'.jpeg',
	'.png',
	'.webp',
	'.gif'
]);

export function isAvatarImage(file: Express.Multer.File): boolean {
	const extension = extname(file.originalname).toLowerCase();

	return (
		ALLOWED_MIME_TYPES.has(file.mimetype) &&
		ALLOWED_EXTENSIONS.has(extension)
	);
}

export function assertAvatarImage(file: Express.Multer.File): void {
	if (!isAvatarImage(file)) {
		throw new RpcException({
			code: RpcStatus.INVALID_ARGUMENT,
			message: 'Only JPEG, PNG, WebP and GIF images are allowed'
		});
	}
}

export function assertAvatarImageHttp(file: Express.Multer.File): void {
	if (!isAvatarImage(file)) {
		throw new BadRequestException(
			'Only JPEG, PNG, WebP and GIF images are allowed'
		);
	}
}

export function avatarFileFilter(
	_req: Request,
	file: Express.Multer.File,
	callback: (error: Error | null, acceptFile: boolean) => void
): void {
	if (!isAvatarImage(file)) {
		callback(
			new BadRequestException(
				'Only JPEG, PNG, WebP and GIF images are allowed'
			),
			false
		);
		return;
	}

	callback(null, true);
}
