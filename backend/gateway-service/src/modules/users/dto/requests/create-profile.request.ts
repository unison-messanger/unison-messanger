import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateProfileRequest {
	@ApiProperty({ example: 'arseny' })
	@IsString()
	@MinLength(3)
	@MaxLength(32)
	public username: string;

	@ApiProperty({ example: 'Arseny' })
	@IsString()
	@MinLength(1)
	@MaxLength(64)
	public displayName: string;

	@ApiPropertyOptional({ example: 'Hello world' })
	@IsOptional()
	@IsString()
	@MaxLength(500)
	public bio?: string;
}
