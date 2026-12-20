import { IsIn, Matches, ValidateIf } from 'class-validator';

export class ManageSecondFactorRequest {
	@IsIn(['start', 'confirm', 'disable'])
	action: 'start' | 'confirm' | 'disable';

	@ValidateIf(
		(request: ManageSecondFactorRequest) =>
			request.action !== 'start' || request.code !== undefined
	)
	@Matches(/^(?:\d{6}|[0-9a-fA-F]{16})$/)
	code?: string;
}
