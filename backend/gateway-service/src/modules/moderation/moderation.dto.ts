import { IsIn, IsString, Matches, MaxLength } from 'class-validator';

export class CreateReportDto {
	@IsString()
	@Matches(/^[A-Za-z0-9_-]{1,128}$/)
	public targetUserId!: string;

	@IsIn(['spam', 'harassment', 'other'])
	public reason!: 'spam' | 'harassment' | 'other';
}

export class ChangeAccountDto {
	@IsIn(['block', 'unblock'])
	public action!: 'block' | 'unblock';
}

export class ReviewReportDto {
	@IsIn(['confirmed', 'dismissed'])
	public outcome!: 'confirmed' | 'dismissed';
}

export class AccountQueryDto {
	@IsString()
	@MaxLength(128)
	public q: string = '';

	@IsString()
	@MaxLength(128)
	public cursor: string = '';
}

export class ReportQueryDto {
	@IsString()
	@MaxLength(128)
	public cursor: string = '';

	@IsIn(['true', 'false'])
	public pending: 'true' | 'false' = 'false';
}

export class AuditQueryDto {
	@IsString()
	@MaxLength(128)
	public cursor: string = '';
}
