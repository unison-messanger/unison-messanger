import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateProfileRequest {
	@ApiProperty({ example: 'arseny', type: 'string' })
	@IsString()
	@MinLength(3)
	@MaxLength(32)
	public username: string;

	@ApiProperty({ example: 'Arseny', type: 'string' })
	@IsString()
	@MinLength(1)
	@MaxLength(64)
	public displayName: string;

	@ApiPropertyOptional({ example: 'Hello world', type: 'string' })
	@IsOptional()
	@IsString()
	@MaxLength(500)
	public bio?: string;

	@ApiPropertyOptional({
		type: 'string',
		format: 'binary',
		description: 'Optional avatar image (JPEG, PNG, WebP or GIF)'
	})
	@IsOptional()
	public file?: Express.Multer.File;
}
