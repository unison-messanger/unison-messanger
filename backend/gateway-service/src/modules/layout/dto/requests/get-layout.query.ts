import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { Equals, IsEnum, IsString } from 'class-validator';

export enum LayoutScreen {
	AUTH = 'auth',
	HOME = 'home'
}

export enum AuthLayoutStep {
	PHONE = 'phone',
	OTP = 'otp'
}

export class GetLayoutQuery {
	@ApiPropertyOptional({
		default: 'ru',
		example: 'en-US',
		description: 'Language tag; LC normalizes it and falls back to ru'
	})
	@IsString()
	public locale: string = 'ru';

	@ApiPropertyOptional({ default: 1, enum: [1] })
	@Type(() => Number)
	@Equals(1)
	public schemaVersion: number = 1;
}

export class GetAuthStepQuery extends GetLayoutQuery {
	@ApiProperty({ enum: AuthLayoutStep })
	@IsEnum(AuthLayoutStep)
	public type: AuthLayoutStep;
}
