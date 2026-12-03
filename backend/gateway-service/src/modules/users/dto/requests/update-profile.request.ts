import { ApiPropertyOptional } from '@nestjs/swagger';
import {
	IsBoolean,
	IsOptional,
	IsString,
	MaxLength,
	MinLength
} from 'class-validator';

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

	@ApiPropertyOptional({ example: 'Available' })
	@IsOptional()
	@IsString()
	@MaxLength(80)
	public status?: string;

	@ApiPropertyOptional({ description: 'Include this profile in user search' })
	@IsOptional()
	@IsBoolean()
	public discoverable?: boolean;

	@ApiPropertyOptional({ description: 'Show status text to other users' })
	@IsOptional()
	@IsBoolean()
	public showStatus?: boolean;
}
