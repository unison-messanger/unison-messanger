import { BadRequestException } from '@nestjs/common';
import type { Request } from 'express';
import { extname } from 'path';

export const MAX_AVATAR_SIZE = 32 << 20;

const mimeByExtension = new Map([
	['.jpg', 'image/jpeg'],
	['.jpeg', 'image/jpeg'],
	['.png', 'image/png'],
	['.webp', 'image/webp'],
	['.gif', 'image/gif']
]);
const imageHeaders: Record<string, Buffer[]> = {
	'image/jpeg': [Buffer.from([0xff, 0xd8, 0xff])],
	'image/png': [
		Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
	],
	'image/gif': [Buffer.from('GIF87a'), Buffer.from('GIF89a')]
};

function imageMatchesMime(file: Express.Multer.File): boolean {
	if (file.mimetype === 'image/webp') {
		return (
			file.buffer.toString('latin1', 0, 4) === 'RIFF' &&
			file.buffer.toString('latin1', 8, 14) === 'WEBPVP'
		);
	}
	return (
		imageHeaders[file.mimetype]?.some((header) =>
			file.buffer.subarray(0, header.length).equals(header)
		) ?? false
	);
}

export function assertAvatarImage(file: Express.Multer.File): void {
	if (!imageMatchesMime(file)) {
		throw new BadRequestException('Image content does not match its type');
	}
}

export function avatarFileFilter(
	_req: Request,
	file: Express.Multer.File,
	callback: (error: Error | null, acceptFile: boolean) => void
): void {
	if (
		mimeByExtension.get(extname(file.originalname).toLowerCase()) !==
		file.mimetype
	) {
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
