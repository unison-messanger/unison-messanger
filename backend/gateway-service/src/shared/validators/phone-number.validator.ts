import {
	isPhoneNumber,
	ValidationArguments,
	ValidatorConstraint,
	ValidatorConstraintInterface
} from 'class-validator';
import { CountryCode } from 'libphonenumber-js';
import { SendOtpRequest } from 'src/modules/auth/dto';

@ValidatorConstraint({ name: 'PhoneNumberValidator', async: false })
export class PhoneNumberValidator implements ValidatorConstraintInterface {
	public validate(value: string, args: ValidationArguments): boolean {
		const object = args.object as SendOtpRequest;

		return isPhoneNumber(value, object.region as CountryCode);
	}

	public defaultMessage(args: ValidationArguments): string {
		const object = args.object as SendOtpRequest;

		return `Phone number is not correctly formatted for ${object.region}`;
	}
}
