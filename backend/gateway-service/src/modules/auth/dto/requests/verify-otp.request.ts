import {
	IsOptional,
	IsString,
	Matches,
	Validate,
	ValidateIf
} from 'class-validator';
import { PhoneNumberValidator } from 'src/shared';

export class VerifyOtpRequest {
	@ValidateIf(
		(request: VerifyOtpRequest) =>
			!request.challenge || request.phone !== undefined
	)
	@Validate(PhoneNumberValidator)
	phone?: string;

	@ValidateIf(
		(request: VerifyOtpRequest) =>
			!request.challenge || request.code !== undefined
	)
	@Matches(/^\d{6}$/)
	code?: string;

	@IsOptional()
	@Matches(/^[A-Za-z0-9_-]{43}$/)
	challenge?: string;

	@ValidateIf(
		(request: VerifyOtpRequest) =>
			Boolean(request.challenge) || request.secondFactorCode !== undefined
	)
	@IsString()
	@Matches(/^(?:\d{6}|[0-9a-fA-F]{16})$/)
	secondFactorCode?: string;
}
