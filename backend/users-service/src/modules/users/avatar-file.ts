import { BadRequestException, FileTypeValidator } from '@nestjs/common';
import type { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';
import { extname } from 'node:path';

const MAX_AVATAR_BYTES = 32 * 1024 * 1024;
const MIME_BY_EXTENSION = new Map([
	['.jpg', 'image/jpeg'],
	['.jpeg', 'image/jpeg'],
	['.png', 'image/png'],
	['.webp', 'image/webp'],
	['.gif', 'image/gif']
]);

function avatarMimeType(
	file: Pick<Express.Multer.File, 'originalname' | 'mimetype'>
) {
	const mime = MIME_BY_EXTENSION.get(
		extname(file.originalname).toLowerCase()
	);
	return mime === file.mimetype ? mime : undefined;
}

export const avatarUploadOptions: MulterOptions = {
	// Busboy emits its limit event when the file reaches the configured size.
	limits: { files: 1, fileSize: MAX_AVATAR_BYTES + 1 },
	fileFilter(_request, file, callback) {
		if (!avatarMimeType(file)) {
			callback(new BadRequestException('Invalid avatar format'), false);
			return;
		}
		callback(null, true);
	}
};

export async function assertAvatarImage(file: Express.Multer.File) {
	const mime = avatarMimeType(file);
	if (!mime || !file.size || file.size > MAX_AVATAR_BYTES) {
		throw new BadRequestException('Invalid avatar format or size');
	}

	// Multer checks the headers. Verify the actual bytes as well.
	const validator = new FileTypeValidator({
		fileType: new RegExp(`^${mime}$`)
	});
	if (!(await validator.isValid(file))) {
		throw new BadRequestException('Invalid avatar image');
	}
}
