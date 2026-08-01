import { IsOptional, IsString } from 'class-validator';

export class MediaValidator {
	@IsString()
	public MEDIA_SERVICE_URL: string;

	@IsOptional()
	@IsString()
	public MEDIA_PUBLIC_URL?: string;

	@IsString()
	public JWT_SECRET: string;
}
