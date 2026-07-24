import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class UpdateProfileRequest {
	@ApiPropertyOptional({ example: 'arseny' })
	@IsOptional()
	@IsString()
	@MinLength(3)
	@MaxLength(32)
	public username?: string;

	@ApiPropertyOptional({ example: 'Arseny' })
	@IsOptional()
	@IsString()
	@MaxLength(64)
	public displayName?: string;

	@ApiPropertyOptional({ example: 'Hello world' })
	@IsOptional()
	@IsString()
	@MaxLength(500)
	public bio?: string;
}
