import { ConfigService } from '@nestjs/config';

import { mediaFileUrl } from '../../../shared/utils/media-url';

export function resolveMediaPublicUrl(configService: ConfigService): string {
	return (
		configService.get<string>('MEDIA_PUBLIC_URL') ||
		configService.getOrThrow<string>('MEDIA_SERVICE_URL')
	);
}

export function mediaUrl(configService: ConfigService, key: string): string {
	return mediaFileUrl(resolveMediaPublicUrl(configService), key);
}
