import {
	BadGatewayException,
	Controller,
	Get,
	Param,
	ParseEnumPipe,
	Query
} from '@nestjs/common';
import {
	ApiExtraModels,
	ApiOkResponse,
	ApiOperation,
	ApiParam,
	ApiResponse,
	ApiTags,
	getSchemaPath
} from '@nestjs/swagger';
import { Screen } from '@unison-messanger/contracts/gen/layout/v1/layout';

import {
	AuthLayoutStep,
	GetAuthStepQuery,
	GetLayoutQuery,
	LayoutScreen
} from './dto/requests/get-layout.query';
import { BottomSheetResponse } from './dto/responses/bottom-sheet.response';
import {
	AuthOtpLayoutResponse,
	AuthPhoneLayoutResponse,
	LayoutResponse
} from './dto/responses/layout.response';
import { LayoutClientGrpc } from './layout.grpc';

@ApiTags('layout')
@ApiResponse({
	status: 400,
	description: 'Invalid screen, locale or schema version'
})
@ApiResponse({ status: 404, description: 'Layout is not published' })
@ApiResponse({
	status: 500,
	description: 'Published layout could not be loaded'
})
@ApiResponse({ status: 502, description: 'Invalid layout service response' })
@ApiResponse({
	status: 503,
	description: 'Layout service or storage is unavailable'
})
@ApiResponse({ status: 504, description: 'Layout service request timed out' })
@Controller('bdui')
export class LayoutController {
	public constructor(private readonly layoutClient: LayoutClientGrpc) {}

	@ApiOperation({
		summary: 'Get a published sign-in step layout',
		description:
			'Returns localized presentation data for the phone or OTP step. The endpoint is public.'
	})
	@ApiExtraModels(AuthPhoneLayoutResponse, AuthOtpLayoutResponse)
	@ApiOkResponse({
		schema: {
			oneOf: [
				{ $ref: getSchemaPath(AuthPhoneLayoutResponse) },
				{ $ref: getSchemaPath(AuthOtpLayoutResponse) }
			],
			discriminator: {
				propertyName: 'type',
				mapping: {
					phone: getSchemaPath(AuthPhoneLayoutResponse),
					otp: getSchemaPath(AuthOtpLayoutResponse)
				}
			}
		}
	})
	@Get('layout/auth-step')
	public async getAuthStep(
		@Query() query: GetAuthStepQuery
	): Promise<AuthPhoneLayoutResponse | AuthOtpLayoutResponse> {
		const { schemaVersion, revision, locale, auth } =
			await this.layoutClient.getLayout({
				screen: Screen.SCREEN_AUTH,
				locale: query.locale,
				schemaVersion: query.schemaVersion
			});
		const { pageTitle, brand, messages, phone, countrySelect, code } =
			auth ?? {};
		if (!pageTitle || !brand?.image || !messages) {
			throw new BadGatewayException('Invalid auth layout metadata');
		}

		const shared = {
			schemaVersion,
			revision,
			locale,
			pageTitle,
			brand: { ...brand, image: brand.image },
			messages
		};
		if (query.type === AuthLayoutStep.PHONE) {
			if (!phone?.submit || !countrySelect) {
				throw new BadGatewayException('Invalid phone layout');
			}
			return {
				...shared,
				type: query.type,
				phone: { ...phone, submit: phone.submit },
				countrySelect
			};
		}

		if (!code?.back || !code.resend) {
			throw new BadGatewayException('Invalid OTP layout');
		}
		return {
			...shared,
			type: query.type,
			code: { ...code, back: code.back, resend: code.resend }
		};
	}

	@ApiOperation({
		summary: 'Get a published screen layout',
		description:
			'Returns layout metadata and exactly one auth or home branch from layout-constructor. Does not require authentication; layouts contain presentation data only.'
	})
	@ApiParam({ name: 'screen', enum: LayoutScreen })
	@ApiExtraModels(LayoutResponse)
	@ApiOkResponse({
		schema: {
			allOf: [{ $ref: getSchemaPath(LayoutResponse) }],
			oneOf: [{ required: ['auth'] }, { required: ['home'] }]
		}
	})
	@Get('layout/:screen')
	public getLayout(
		@Param('screen', new ParseEnumPipe(LayoutScreen)) screen: LayoutScreen,
		@Query() query: GetLayoutQuery
	) {
		return this.layoutClient.getLayout({
			screen:
				screen === LayoutScreen.AUTH
					? Screen.SCREEN_AUTH
					: Screen.SCREEN_HOME,
			locale: query.locale,
			schemaVersion: query.schemaVersion
		});
	}

	@ApiOperation({
		summary: 'Get home bottom sheet',
		description:
			'Returns home layout navigation from layout-constructor in the existing bottom-sheet format. Icon URLs are the published public media-service URLs.'
	})
	@ApiOkResponse({ type: BottomSheetResponse })
	@Get('bottom-sheet')
	public async getBottomSheet(
		@Query() query: GetLayoutQuery
	): Promise<BottomSheetResponse> {
		const layout = await this.layoutClient.getLayout({
			screen: Screen.SCREEN_HOME,
			locale: query.locale,
			schemaVersion: query.schemaVersion
		});
		const items = layout.home?.bottomNavigation?.items;
		if (!items?.length) {
			throw new BadGatewayException(
				'Layout service returned no navigation'
			);
		}

		return {
			items: items.map(({ image, label, link }) => {
				if (!image || !label?.color) {
					throw new BadGatewayException(
						'Invalid layout navigation item'
					);
				}
				return {
					image,
					label: { value: label.value, color: label.color },
					link
				};
			})
		};
	}
}
