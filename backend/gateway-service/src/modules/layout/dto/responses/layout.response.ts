import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type * as Layout from '@unison-messanger/contracts/gen/layout/v1/layout';

import { AuthLayoutStep } from '../requests/get-layout.query';

import { NavigationItemResponse, ThemedObject } from './navigation.response';

class BrandResponse implements Layout.Brand {
	@ApiProperty()
	public title: string;

	@ApiProperty({ type: ThemedObject })
	public image: ThemedObject;

	@ApiProperty()
	public alt: string;
}

class ActionResponse implements Layout.Action {
	@ApiProperty()
	public key: string;

	@ApiProperty()
	public label: string;
}

class PhoneStepResponse implements Layout.PhoneStep {
	@ApiProperty({ enum: ['phone'] })
	public key: string;

	@ApiProperty()
	public label: string;

	@ApiProperty()
	public placeholder: string;

	@ApiProperty()
	public hint: string;

	@ApiProperty({ type: ActionResponse })
	public submit: ActionResponse;
}

class CountrySelectResponse implements Layout.CountrySelect {
	@ApiProperty({ enum: ['country'] })
	public key: string;

	@ApiProperty()
	public searchPlaceholder: string;

	@ApiProperty()
	public emptyMessage: string;

	@ApiProperty()
	public openLabel: string;

	@ApiProperty()
	public closeLabel: string;
}

class ResendActionResponse
	extends ActionResponse
	implements Layout.ResendAction
{
	@ApiProperty({ example: 'Resend code in {seconds}s' })
	public countdownLabel: string;
}

class CodeStepResponse implements Layout.CodeStep {
	@ApiProperty({ enum: ['code'] })
	public key: string;

	@ApiProperty()
	public label: string;

	@ApiProperty()
	public hint: string;

	@ApiProperty({ type: ActionResponse })
	public back: ActionResponse;

	@ApiProperty({ type: ResendActionResponse })
	public resend: ResendActionResponse;
}

class AuthMessagesResponse implements Layout.AuthMessages {
	@ApiProperty()
	public sendCodeError: string;

	@ApiProperty()
	public invalidCode: string;

	@ApiProperty()
	public invalidPhone: string;

	@ApiProperty()
	public networkError: string;

	@ApiProperty()
	public verifyError: string;

	@ApiProperty()
	public otpRateLimited: string;
}

class AuthLayoutResponse implements Layout.AuthLayout {
	@ApiProperty()
	public pageTitle: string;

	@ApiProperty({ type: BrandResponse })
	public brand: BrandResponse;

	@ApiProperty({ type: PhoneStepResponse })
	public phone: PhoneStepResponse;

	@ApiProperty({ type: CountrySelectResponse })
	public countrySelect: CountrySelectResponse;

	@ApiProperty({ type: CodeStepResponse })
	public code: CodeStepResponse;

	@ApiProperty({ type: AuthMessagesResponse })
	public messages: AuthMessagesResponse;
}

class BottomNavigationResponse implements Layout.BottomNavigation {
	@ApiProperty({ type: [NavigationItemResponse], minItems: 1, maxItems: 4 })
	public items: NavigationItemResponse[];
}

class HomeLayoutResponse implements Layout.HomeLayout {
	@ApiProperty({ type: BottomNavigationResponse })
	public bottomNavigation: BottomNavigationResponse;
}

class LayoutMetadata {
	@ApiProperty({ enum: [1] })
	public schemaVersion: number;

	@ApiProperty({
		example: 'auth-ru-1',
		description: 'Opaque publication revision'
	})
	public revision: string;

	@ApiProperty({
		enum: ['ru', 'en'],
		description: 'Effective publication locale'
	})
	public locale: string;
}

export class LayoutResponse
	extends LayoutMetadata
	implements Layout.GetLayoutResponse
{
	@ApiPropertyOptional({ type: AuthLayoutResponse })
	public auth?: AuthLayoutResponse;

	@ApiPropertyOptional({ type: HomeLayoutResponse })
	public home?: HomeLayoutResponse;
}

class AuthStepLayoutResponse extends LayoutMetadata {
	@ApiProperty()
	public pageTitle: string;

	@ApiProperty({ type: BrandResponse })
	public brand: BrandResponse;

	@ApiProperty({ type: AuthMessagesResponse })
	public messages: AuthMessagesResponse;
}

export class AuthPhoneLayoutResponse extends AuthStepLayoutResponse {
	@ApiProperty({ enum: [AuthLayoutStep.PHONE] })
	public type: AuthLayoutStep.PHONE;

	@ApiProperty({ type: PhoneStepResponse })
	public phone: PhoneStepResponse;

	@ApiProperty({ type: CountrySelectResponse })
	public countrySelect: CountrySelectResponse;
}

export class AuthOtpLayoutResponse extends AuthStepLayoutResponse {
	@ApiProperty({ enum: [AuthLayoutStep.OTP] })
	public type: AuthLayoutStep.OTP;

	@ApiProperty({ type: CodeStepResponse })
	public code: CodeStepResponse;
}
