import { IsInt, Max, Min } from 'class-validator';

export class HttpValidator {
	@IsInt()
	@Min(1)
	@Max(65535)
	public HTTP_PORT: number;
}
