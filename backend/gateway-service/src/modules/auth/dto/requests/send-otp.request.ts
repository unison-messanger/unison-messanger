import { ApiProperty } from '@nestjs/swagger';
import { IsString, Validate } from 'class-validator';
import { PhoneNumberValidator } from 'src/shared';

export class SendOtpRequest {
	@ApiProperty({
		example: 'RU'
	})
	@IsString()
	region: string;

	@ApiProperty({
		example: '+79155182245'
	})
	@Validate(PhoneNumberValidator)
	phone: string;
}
