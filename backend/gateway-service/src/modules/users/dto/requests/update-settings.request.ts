import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString } from 'class-validator';

const privacyOptions = ['EVERYBODY', 'CONTACTS_ONLY', 'NOBODY'];
const fontSizes = [
	'SYSTEM',
	'SIZE_XS',
	'SIZE_S',
	'SIZE_M',
	'SIZE_L',
	'SIZE_XL'
];

export class UpdateSettingsRequest {
	@ApiPropertyOptional({ example: 'SYSTEM' })
	@IsOptional()
	@IsString()
	public localeLanguage?: string;

	@ApiPropertyOptional({ example: 'SYSTEM' })
	@IsOptional()
	@IsString()
	public theme?: string;

	@ApiPropertyOptional({ example: 'default' })
	@IsOptional()
	@IsString()
	public chatTheme?: string;

	@ApiPropertyOptional({ enum: privacyOptions })
	@IsOptional()
	@IsIn(privacyOptions)
	public phone?: string;

	@ApiPropertyOptional({ enum: privacyOptions })
	@IsOptional()
	@IsIn(privacyOptions)
	public lastSeen?: string;

	@ApiPropertyOptional({ enum: privacyOptions })
	@IsOptional()
	@IsIn(privacyOptions)
	public profilePhotos?: string;

	@ApiPropertyOptional({ enum: fontSizes })
	@IsOptional()
	@IsIn(fontSizes)
	public fontSize?: string;

	@ApiPropertyOptional({ example: 'none' })
	@IsOptional()
	@IsString()
	public personalColorsProfile?: string;

	@ApiPropertyOptional({ example: 'none' })
	@IsOptional()
	@IsString()
	public personalColorsName?: string;
}
