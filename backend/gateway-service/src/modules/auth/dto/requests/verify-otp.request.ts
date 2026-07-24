import { ApiProperty } from '@nestjs/swagger';
import { IsString, Validate } from 'class-validator';
import { PhoneNumberValidator } from 'src/shared';

export class VerifyOtpRequest {
	@ApiProperty({
		example: '+79155182245'
	})
	@Validate(PhoneNumberValidator)
	phone: string;

	@ApiProperty({
		example: '123456'
	})
	@IsString()
	code: string;
}
