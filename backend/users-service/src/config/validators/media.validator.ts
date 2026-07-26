import { IsString } from 'class-validator';

export class MediaValidator {
	@IsString()
	public MEDIA_SERVICE_URL: string;
}
